Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
pasta = fso.GetParentFolderName(WScript.ScriptFullName)
If Not fso.FolderExists(pasta & "\data") Then fso.CreateFolder(pasta & "\data")
q = Chr(34)
sh.Run "cmd /c cd /d " & q & pasta & q & " && node src\index.js >> data\bot.log 2>&1", 0, False
