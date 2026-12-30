using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Text;
using System.Windows.Forms;

[assembly: AssemblyTitle("UNK-editor")]
[assembly: AssemblyDescription("Запуск офлайн-редактора UNK")]
[assembly: AssemblyProduct("UNK-editor")]
[assembly: AssemblyVersion("1.4.0.0")]
[assembly: AssemblyFileVersion("1.4.0.0")]

namespace UnkEditorLauncher
{
    internal static class Program
    {
        [STAThread]
        private static int Main()
        {
            string appDir = Path.GetFullPath(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "app"));
            string node = Path.Combine(appDir, "runtime", "node.exe");
            string script = Path.Combine(appDir, "tools", "editor-kit-start.js");

            if (!File.Exists(node) || !File.Exists(script))
            {
                ShowError("Не найдены файлы редактора. Распакуйте весь комплект UNK-editor целиком " +
                    "и запускайте START-EDITOR.exe из его корня.");
                return 1;
            }

            ProcessStartInfo info = new ProcessStartInfo();
            info.FileName = node;
            info.Arguments = "\"" + script + "\"";
            info.WorkingDirectory = appDir;
            info.UseShellExecute = false;
            info.CreateNoWindow = true;
            info.RedirectStandardOutput = true;
            info.RedirectStandardError = true;
            info.StandardOutputEncoding = new UTF8Encoding(false);
            info.StandardErrorEncoding = new UTF8Encoding(false);

            try
            {
                using (Process process = Process.Start(info))
                {
                    if (process == null)
                    {
                        ShowError("Не удалось запустить редактор. Попробуйте открыть START-EDITOR.exe ещё раз.");
                        return 1;
                    }
                    string output = process.StandardOutput.ReadToEnd();
                    string error = process.StandardError.ReadToEnd();
                    process.WaitForExit();
                    if (process.ExitCode != 0)
                    {
                        string details = (error + "\n" + output).Trim();
                        ShowError(details.Length > 0
                            ? details
                            : "Не удалось запустить редактор. Попробуйте открыть START-EDITOR.exe ещё раз.");
                        return process.ExitCode;
                    }
                    return 0;
                }
            }
            catch (Exception ex)
            {
                ShowError("Не удалось запустить редактор: " + ex.Message);
                return 1;
            }
        }

        private static void ShowError(string text)
        {
            try
            {
                if (text.Length > 700) text = text.Substring(0, 700) + "…";
                MessageBox.Show(text, "UNK — редактор", MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
            catch
            {
                /* Если окно сообщения недоступно, просто завершаемся. */
            }
        }
    }
}
