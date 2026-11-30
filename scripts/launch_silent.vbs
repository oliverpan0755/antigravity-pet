Set WshShell = CreateObject("WScript.Shell")
Set FSO = CreateObject("Scripting.FileSystemObject")
ScriptDir = FSO.GetParentFolderName(WScript.ScriptFullName)
RootDir = FSO.GetParentFolderName(ScriptDir)
WshShell.CurrentDirectory = RootDir
WshShell.Run "cmd.exe /c """ & RootDir & "\启动Gemini猫娘桌宠.bat""", 0, False
