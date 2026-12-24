// One short-lived COM apartment per query or selection. No persistent device cache.
#define COBJMACROS
#define INITGUID
#include <windows.h>
#include <shellapi.h>
#include <mmdeviceapi.h>
#include <ks.h>
#include <devicetopology.h>
#include <functiondiscoverykeys_devpkey.h>
#include <cfgmgr32.h>
#include <stdio.h>
#include <io.h>
#include <fcntl.h>

static const GUID policyClass = {0x870af99c,0x171d,0x4f9e,{0xaf,0x0d,0xe6,0x3d,0xf4,0x0c,0x2b,0xc9}};
static const GUID policyInterface = {0xf8679f50,0x850a,0x41cf,{0x9c,0x72,0x43,0x0f,0x29,0x02,0x90,0xc8}};
// IPolicyConfig (undocumented): IUnknown, ten format/period/share/property
// methods, then SetDefaultEndpoint and SetEndpointVisibility.
typedef struct Policy Policy;
typedef struct {
    IUnknownVtbl base;
    void *unused[10];
    HRESULT (STDMETHODCALLTYPE *set)(Policy *, LPCWSTR, ERole);
    HRESULT (STDMETHODCALLTYPE *visibility)(Policy *, LPCWSTR, BOOL);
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

// Windows SDK ksmedia.h, KSPROPSETID_BtAudio / KSPROPERTY_ONESHOT_RECONNECT (0) and DISCONNECT (1).
// Send the Bluetooth-specific request to this endpoint's topology filter only.
// Success means the driver accepted the request. The plugin checks DEVICE_STATE_ACTIVE.
static HRESULT bluetoothAudio(IMMDeviceEnumerator *enumerator, IMMDevice *endpoint, BOOL disconnect) {
    static const GUID btAudio = {0x7fa06c40,0xb8f6,0x4c7e,{0x85,0x56,0xe8,0xc3,0x3a,0x12,0xe5,0x4d}};
    IDeviceTopology *topology = NULL;
    IConnector *connector = NULL;
    IMMDevice *filter = NULL;
    IKsControl *control = NULL;
    LPWSTR id = NULL;
    HRESULT hr = IMMDevice_Activate(endpoint, &IID_IDeviceTopology, CLSCTX_ALL,
                                    NULL, (void **)&topology);
    if (SUCCEEDED(hr)) hr = IDeviceTopology_GetConnector(topology, 0, &connector);
    if (SUCCEEDED(hr)) hr = IConnector_GetDeviceIdConnectedTo(connector, &id);
    if (SUCCEEDED(hr) && id) hr = IMMDeviceEnumerator_GetDevice(enumerator, id, &filter);
    if (filter) hr = IMMDevice_Activate(filter, &IID_IKsControl, CLSCTX_ALL, NULL, (void **)&control);
    else hr = E_NOINTERFACE;
    if (SUCCEEDED(hr)) {
        KSPROPERTY request = {0};
        request.Set = btAudio;
        request.Id = disconnect ? 1 : 0;
        request.Flags = KSPROPERTY_TYPE_GET;
        ULONG returned = 0;
        hr = control->lpVtbl->KsProperty(control, &request, sizeof(request), NULL, 0, &returned);
        control->lpVtbl->Release(control);
    }
    if (filter) IMMDevice_Release(filter);
    CoTaskMemFree(id);
    if (connector) IConnector_Release(connector);
    if (topology) IDeviceTopology_Release(topology);
    return hr;
}

// Resolve Bluetooth containers once per snapshot. Send only snapshot-local
// group numbers to the plugin, never Bluetooth addresses or PnP instance IDs.
static GUID *groups;
static size_t groupCount;
static void collectBluetooth(WCHAR *bus) {
    ULONG count;
    const ULONG flags = CM_GETIDLIST_FILTER_ENUMERATOR;
    if (CM_Get_Device_ID_List_SizeW(&count, bus, flags) != CR_SUCCESS || count < 2) return;
    WCHAR *ids = calloc(count, sizeof(WCHAR));
    if (!ids) return;
    if (CM_Get_Device_ID_ListW(bus, ids, count, flags) == CR_SUCCESS) {
        for (WCHAR *id = ids; *id; id += wcslen(id) + 1) {
            DEVINST node;
            DEVPROPTYPE type;
            GUID container;
            ULONG size = sizeof(container);
            if (CM_Locate_DevNodeW(&node, id, CM_LOCATE_DEVNODE_PHANTOM) != CR_SUCCESS ||
                CM_Get_DevNode_PropertyW(node, (const DEVPROPKEY *)&PKEY_Device_ContainerId,
                    &type, (BYTE *)&container, &size, 0) != CR_SUCCESS ||
                type != DEVPROP_TYPE_GUID || size != sizeof(container)) continue;
            GUID *next = realloc(groups, (groupCount + 1) * sizeof(GUID));
            if (!next) break;
            groups = next;
            groups[groupCount++] = container;
        }
    }
    free(ids);
}

static unsigned bluetoothGroup(const PROPVARIANT *value) {
    static const GUID empty = {0};
    static const GUID computer = {0,0,0,{0xff,0xff,0xff,0xff,0xff,0xff,0xff,0xff}};
    if (value->vt != VT_CLSID || !value->puuid ||
        IsEqualGUID(value->puuid, &empty) || IsEqualGUID(value->puuid, &computer)) return 0;
    for (size_t i = 0; i < groupCount; ++i)
        if (IsEqualGUID(value->puuid, &groups[i])) return (unsigned)i + 1;
    return 0;
}

// With a requested ID, preflight its direction and availability before any writes.
static void scan(IMMDeviceEnumerator *enumerator, EDataFlow flow, LPCWSTR requested, BOOL allStates) {
    IMMDeviceCollection *devices;
    check(IMMDeviceEnumerator_EnumAudioEndpoints(enumerator,flow,allStates ? DEVICE_STATEMASK_ALL : DEVICE_STATE_ACTIVE,&devices));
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
            PROPVARIANT name = {0}, form = {0}, container = {0};
            if (SUCCEEDED(IMMDevice_OpenPropertyStore(device,STGM_READ,&store))) {
                IPropertyStore_GetValue(store,&PKEY_Device_FriendlyName,&name);
                if (groupCount) IPropertyStore_GetValue(store,&PKEY_Device_ContainerId,&container);
                if (allStates && flow == eRender)
                    IPropertyStore_GetValue(store,&PKEY_AudioEndpoint_FormFactor,&form);
                IPropertyStore_Release(store);
            }
            printf("%s\t%d\t", flow == eRender ? "output" : "input", current && !wcscmp(current,id));
            field(id);
            putchar('\t');
            field(name.vt == VT_LPWSTR ? name.pwszVal : id);
            if (allStates) {
                DWORD state;
                if (FAILED(IMMDevice_GetState(device,&state))) state = 0;
                BOOL display = form.vt == VT_UI4 && form.ulVal == DigitalAudioDisplayDevice;
                printf("\t%lu\t%d\t%u", (unsigned long)state, display, bluetoothGroup(&container));
            }
            putchar('\n');
            PropVariantClear(&name);
            PropVariantClear(&form);
            PropVariantClear(&container);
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
    BOOL allStates = argc == 2 && !wcscmp(argv[1], L"endpoints");
    if (argc == 2 && !allStates) {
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
    if (argc == 4 && (!wcscmp(argv[1], L"enable") || !wcscmp(argv[1], L"disable") ||
                      !wcscmp(argv[1], L"disconnect") || !wcscmp(argv[1], L"reconnect"))) {
        if (!*argv[3] || (wcscmp(argv[2], L"input") && wcscmp(argv[2], L"output"))) return 4;
        EDataFlow flow = !wcscmp(argv[2], L"input") ? eCapture : eRender;
        scan(enumerator, flow, argv[3], TRUE);
        IMMDevice *device;
        DWORD state;
        check(IMMDeviceEnumerator_GetDevice(enumerator, argv[3], &device));
        check(IMMDevice_GetState(device, &state));
        if (!wcscmp(argv[1], L"reconnect")) {
            if (state != DEVICE_STATE_ACTIVE) check(bluetoothAudio(enumerator, device, FALSE));
        } else if (!wcscmp(argv[1], L"disconnect")) {
            if (state != DEVICE_STATE_ACTIVE) return 3;
            HRESULT hr = bluetoothAudio(enumerator, device, TRUE);
            // Report unsupported filters without changing endpoint visibility.
            if (hr == E_NOINTERFACE || hr == E_NOTIMPL ||
                hr == HRESULT_FROM_WIN32(ERROR_NOT_SUPPORTED) ||
                hr == HRESULT_FROM_WIN32(ERROR_INVALID_FUNCTION) ||
                hr == HRESULT_FROM_WIN32(ERROR_SET_NOT_FOUND) ||
                hr == HRESULT_FROM_WIN32(ERROR_NOT_FOUND)) {
                puts("unsupported");
            } else {
                check(hr);
                puts("requested");
            }
        } else {
            BOOL enable = !wcscmp(argv[1], L"enable");
            if (state != (enable ? DEVICE_STATE_DISABLED : DEVICE_STATE_ACTIVE)) return 3;
            Policy *policy;
            check(CoCreateInstance(&policyClass,NULL,CLSCTX_ALL,&policyInterface,(void **)&policy));
            check(policy->table->visibility(policy, argv[3], enable));
            policy->table->base.Release((IUnknown *)policy);
        }
        IMMDevice_Release(device);
    } else if (argc == 4 && !wcscmp(argv[1],L"select")) {
        Policy *policy;
        for (int i=0;i<2;i++) if (*argv[i+2]) scan(enumerator,i,argv[i+2],FALSE);
        check(CoCreateInstance(&policyClass,NULL,CLSCTX_ALL,&policyInterface,(void **)&policy));
        for (int i=0;i<2;i++) if (*argv[i+2])
            for (int role=0;role<3;role++) check(policy->table->set(policy,argv[i+2],role));
        policy->table->base.Release((IUnknown *)policy);
    } else if (argc == 1 || allStates) {
        if (allStates) {
            collectBluetooth(L"BTHENUM");
            collectBluetooth(L"BTHHFENUM");
            collectBluetooth(L"BTHLEDEVICE");
            collectBluetooth(L"BTHLE");
        }
        scan(enumerator,eRender,NULL,allStates);
        scan(enumerator,eCapture,NULL,allStates);
        free(groups);
    } else return 4;
    IMMDeviceEnumerator_Release(enumerator);
    CoUninitialize();
    return 0;
}
