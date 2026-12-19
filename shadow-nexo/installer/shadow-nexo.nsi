; Shadow Nexo - instalador (NSIS). makensis -DVERSION=x -DSRC=<carpeta> -DOUTFILE=<exe> shadow-nexo.nsi
Unicode true
SetCompressor /SOLID lzma
RequestExecutionLevel user
!include "MUI2.nsh"
Name "Shadow Nexo ${VERSION}"
OutFile "${OUTFILE}"
InstallDir "$LOCALAPPDATA\Programs\Shadow Nexo"
InstallDirRegKey HKCU "Software\ShadowNexo" "Dir"
!define MUI_ABORTWARNING
!define UNKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\ShadowNexo"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\ShadowNexo.exe"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Spanish"

Section
  SetOutPath "$INSTDIR"
  File /r "${SRC}\*.*"
  WriteUninstaller "$INSTDIR\Desinstalar.exe"
  CreateShortcut "$DESKTOP\Shadow Nexo.lnk" "$INSTDIR\ShadowNexo.exe"
  CreateShortcut "$SMPROGRAMS\Shadow Nexo.lnk" "$INSTDIR\ShadowNexo.exe"
  WriteRegStr HKCU "Software\ShadowNexo" "Dir" "$INSTDIR"
  WriteRegStr HKCU "${UNKEY}" "DisplayName" "Shadow Nexo"
  WriteRegStr HKCU "${UNKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNKEY}" "DisplayIcon" "$INSTDIR\ShadowNexo.exe"
  WriteRegStr HKCU "${UNKEY}" "UninstallString" '"$INSTDIR\Desinstalar.exe"'
SectionEnd

; No se borran NexoData ni userdata: son del usuario.
Section "Uninstall"
  RMDir /r "$INSTDIR\resources"
  RMDir /r "$INSTDIR\locales"
  Delete "$INSTDIR\*.exe"
  Delete "$INSTDIR\*.dll"
  Delete "$INSTDIR\*.pak"
  Delete "$INSTDIR\*.bin"
  Delete "$INSTDIR\*.dat"
  Delete "$INSTDIR\*.json"
  Delete "$INSTDIR\LICENSE.electron.txt"
  Delete "$INSTDIR\LICENSES.chromium.html"
  RMDir "$INSTDIR"
  Delete "$DESKTOP\Shadow Nexo.lnk"
  Delete "$SMPROGRAMS\Shadow Nexo.lnk"
  DeleteRegKey HKCU "${UNKEY}"
  DeleteRegKey HKCU "Software\ShadowNexo"
SectionEnd
