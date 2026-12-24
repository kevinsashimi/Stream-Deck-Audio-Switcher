// A GUI process keeps the Windows file dialog independent of audio polling.
// Only the local plugin process receives the selected path through its pipe.
#include <windows.h>
#include <commdlg.h>

int WINAPI wWinMain(HINSTANCE instance, HINSTANCE previous, PWSTR command, int show) {
    static WCHAR path[32768];
    static char utf8[sizeof(path) * 2];
    OPENFILENAMEW dialog = {0};
    dialog.lStructSize = sizeof(dialog);
    dialog.lpstrTitle = L"Choose a Stream Deck audio icon";
    dialog.lpstrFilter = L"Images (*.png, *.jpg, *.jpeg, *.webp)\0*.png;*.jpg;*.jpeg;*.webp\0";
    dialog.lpstrFile = path;
    dialog.nMaxFile = ARRAYSIZE(path);
    dialog.Flags = OFN_EXPLORER | OFN_FILEMUSTEXIST | OFN_PATHMUSTEXIST |
                   OFN_NOCHANGEDIR | OFN_DONTADDTORECENT | OFN_HIDEREADONLY;
    if (!GetOpenFileNameW(&dialog)) return CommDlgExtendedError() ? 1 : 0;

    int length = WideCharToMultiByte(CP_UTF8, WC_ERR_INVALID_CHARS, path, -1,
                                     utf8, sizeof(utf8), NULL, NULL);
    if (length <= 1) return 2;
    DWORD written;
    DWORD size = (DWORD)length - 1;
    return WriteFile(GetStdHandle(STD_OUTPUT_HANDLE), utf8, size, &written, NULL)
           && written == size ? 0 : 3;
}
