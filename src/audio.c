// One short-lived COM apartment per query or selection. No persistent device cache.
#define COBJMACROS
#define INITGUID
#include <windows.h>
#include <shellapi.h>
#include <mmdeviceapi.h>
#include <endpointvolume.h>
#include <functiondiscoverykeys_devpkey.h>
#include <stdio.h>
#include <io.h>
#include <fcntl.h>

static const GUID policyClass = {0x870af99c,0x171d,0x4f9e,{0xaf,0x0d,0xe6,0x3d,0xf4,0x0c,0x2b,0xc9}};
static const GUID policyInterface = {0xf8679f50,0x850a,0x41cf,{0x9c,0x72,0x43,0x0f,0x29,0x02,0x90,0xc8}};
// IPolicyConfig (undocumented): IUnknown, ten format/period/share/property
// methods, then SetDefaultEndpoint. Only the three standard audio roles.
typedef struct Policy Policy;
typedef struct {
    IUnknownVtbl base;
    void *unused[10];
    HRESULT (STDMETHODCALLTYPE *set)(Policy *, LPCWSTR, ERole);
} PolicyTable;
struct Policy { PolicyTable *table; };

static void check(HRESULT result) {
    if (FAILED(result)) {
        fprintf(stderr, "Core Audio HRESULT %08lx\n", (unsigned long)result);
        exit(1);
    }
}

static void field(LPWSTR value) {
    for (LPWSTR p = value; *p; ++p) if (*p < 32) *p = L' ';
    int n = WideCharToMultiByte(CP_UTF8,0,value,-1,NULL,0,NULL,NULL);
    char *buf = malloc(n);
    if (!buf || !n || !WideCharToMultiByte(CP_UTF8,0,value,-1,buf,n,NULL,NULL)) exit(2);
    fputs(buf,stdout);
    free(buf);
}

// Return -1 for an inaccessible mute state. Never infer "unmuted" on failure.
static int endpointMute(IMMDevice *device, BOOL toggle) {
    IAudioEndpointVolume *volume;
    HRESULT hr = IMMDevice_Activate(device, &IID_IAudioEndpointVolume, CLSCTX_ALL,
                                    NULL, (void **)&volume);
    if (FAILED(hr)) return -1;
    BOOL muted = FALSE;
    hr = IAudioEndpointVolume_GetMute(volume, &muted);
    if (toggle && SUCCEEDED(hr)) {
        BOOL target = !muted;
        hr = IAudioEndpointVolume_SetMute(volume, target, NULL);
        if (SUCCEEDED(hr)) hr = IAudioEndpointVolume_GetMute(volume, &muted);
        if (SUCCEEDED(hr) && !!muted != target) hr = E_FAIL;
    }
    IAudioEndpointVolume_Release(volume);
    return FAILED(hr) ? -1 : !!muted;
}

// With a requested ID, preflight its direction and availability before any writes.
static void scan(IMMDeviceEnumerator *enumerator, EDataFlow flow, LPCWSTR requested, BOOL readMute) {
    IMMDeviceCollection *devices;
    check(IMMDeviceEnumerator_EnumAudioEndpoints(enumerator,flow,DEVICE_STATE_ACTIVE,&devices));
    UINT count;
    check(IMMDeviceCollection_GetCount(devices,&count));
    LPWSTR current = NULL;
    IMMDevice *def;
    HRESULT hr = IMMDeviceEnumerator_GetDefaultAudioEndpoint(enumerator,flow,eMultimedia,&def);
    if (SUCCEEDED(hr)) {
        check(IMMDevice_GetId(def,&current));
        IMMDevice_Release(def);
    } else if (hr != HRESULT_FROM_WIN32(ERROR_NOT_FOUND)) check(hr);
    BOOL found = FALSE;
    for (UINT i = 0; i < count; ++i) {
        IMMDevice *device;
        LPWSTR id;
        check(IMMDeviceCollection_Item(devices,i,&device));
        check(IMMDevice_GetId(device,&id));
        if (requested) {
            if (!wcscmp(requested,id)) found = TRUE;
        } else {
            IPropertyStore *store;
            PROPVARIANT name = {0};
            if (SUCCEEDED(IMMDevice_OpenPropertyStore(device,STGM_READ,&store))) {
                IPropertyStore_GetValue(store,&PKEY_Device_FriendlyName,&name);
                IPropertyStore_Release(store);
            }
            printf("%s\t%d\t", flow == eRender ? "output" : "input", current && !wcscmp(current,id));
            field(id);
            putchar('\t');
            field(name.vt == VT_LPWSTR ? name.pwszVal : id);
            if (readMute) printf("\t%d", endpointMute(device, FALSE));
            putchar('\n');
            PropVariantClear(&name);
        }
        CoTaskMemFree(id);
        IMMDevice_Release(device);
    }
    CoTaskMemFree(current);
    IMMDeviceCollection_Release(devices);
    if (requested && !found) exit(3);
}

int wmain(int argc, wchar_t **argv) {
    // Launch independently of Core Audio availability, including on PCs with no endpoints.
    BOOL readMute = argc == 2 && !wcscmp(argv[1], L"volumes");
    if (argc == 2 && !readMute) {
        BOOL panel = !wcscmp(argv[1], L"panel");
        if (!panel && wcscmp(argv[1], L"settings")) return 4;
        check(CoInitializeEx(NULL, COINIT_APARTMENTTHREADED));
        WCHAR system[MAX_PATH];
        UINT len = GetSystemDirectoryW(system, MAX_PATH);
        if (!len || len >= MAX_PATH) return 5;
        WCHAR control[MAX_PATH + 16];
        swprintf(control, ARRAYSIZE(control), L"%ls\\control.exe", system);
        SHELLEXECUTEINFOW launch = {0};
        launch.cbSize = sizeof(launch);
        launch.fMask = SEE_MASK_NOASYNC | SEE_MASK_FLAG_NO_UI;
        launch.lpFile = panel ? control : L"ms-settings:sound";
        launch.lpParameters = panel ? L"mmsys.cpl,,0" : NULL;
        launch.lpDirectory = system;
        launch.nShow = SW_SHOWNORMAL;
        BOOL opened = ShellExecuteExW(&launch);
        CoUninitialize();
        return opened ? 0 : 5;
    }
    _setmode(_fileno(stdout), _O_BINARY);
    check(CoInitializeEx(NULL, COINIT_MULTITHREADED));
    IMMDeviceEnumerator *enumerator;
    check(CoCreateInstance(&CLSID_MMDeviceEnumerator,NULL,CLSCTX_ALL,
                           &IID_IMMDeviceEnumerator,(void **)&enumerator));
    if (argc == 4 && !wcscmp(argv[1], L"toggle")) {
        if (wcscmp(argv[2], L"input") && wcscmp(argv[2], L"output")) return 4;
        EDataFlow flow = !wcscmp(argv[2], L"input") ? eCapture : eRender;
        IMMDevice *device;
        if (*argv[3]) {
            scan(enumerator, flow, argv[3], FALSE);
            check(IMMDeviceEnumerator_GetDevice(enumerator, argv[3], &device));
        } else {
            check(IMMDeviceEnumerator_GetDefaultAudioEndpoint(enumerator, flow, eMultimedia, &device));
        }
        int result = endpointMute(device, TRUE);
        IMMDevice_Release(device);
        if (result < 0) return 6;
    } else if (argc == 4 && !wcscmp(argv[1],L"select")) {
        Policy *policy;
        for (int i=0;i<2;i++) if (*argv[i+2]) scan(enumerator,i,argv[i+2],FALSE);
        check(CoCreateInstance(&policyClass,NULL,CLSCTX_ALL,&policyInterface,(void **)&policy));
        for (int i=0;i<2;i++) if (*argv[i+2])
            for (int role=0;role<3;role++) check(policy->table->set(policy,argv[i+2],role));
        policy->table->base.Release((IUnknown *)policy);
    } else if (argc == 1 || readMute) {
        scan(enumerator,eRender,NULL,readMute);
        scan(enumerator,eCapture,NULL,readMute);
    } else return 4;
    IMMDeviceEnumerator_Release(enumerator);
    CoUninitialize();
    return 0;
}
