using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Windows.Forms;
using Microsoft.Win32;

internal sealed class Setup : Form
{
    const string Portal = "https://addons.mozilla.org/ru/developers/addon/submit/distribution";
    readonly Label message = new Label();
    readonly Button install = new Button();
    string zen;

    [STAThread]
    static int Main(string[] args)
    {
        if (args.Length == 1 && args[0] == "--check")
        {
            try { Package.Import(Package.Export()); return 1; }
            catch (InvalidDataException) { return 0; }
        }
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.Run(new Setup(args));
        return 0;
    }

    Setup(string[] args)
    {
        Text = "Установка Filter4K";
        StartPosition = FormStartPosition.CenterScreen;
        AutoScaleDimensions = new SizeF(96, 96);
        AutoScaleMode = AutoScaleMode.Dpi;
        ClientSize = new Size(520, 368);
        FormBorderStyle = FormBorderStyle.FixedDialog;
        MaximizeBox = false;
        BackColor = Color.FromArgb(22,22,22);
        ForeColor = Color.White;
        Font = new Font("Segoe UI", 10);
        var title = new Label {Text="Filter4K   /   Zen", Font=new Font("Segoe UI", 19, FontStyle.Bold)};
        title.SetBounds(24,18,455,47);
        Controls.Add(title);
        message.SetBounds(26,78,466,108);
        Controls.Add(message);
        message.Text = "Для постоянной установки нужна подпись Mozilla. Откройте сайт, выберите «Самостоятельно» (On your own) и загрузите ZIP из открывшейся папки. Скачайте подписанный XPI и перетащите его сюда.";
        var sign = ActionButton("Открыть Mozilla и папку с ZIP", 192);
        sign.Click += delegate { Run(Sign); };
        install = ActionButton("Выбрать подписанный XPI", 246);
        install.BackColor = Color.White;
        install.ForeColor = Color.Black;
        install.Click += delegate { Run(Install); };
        var note = new Label {Text="Версия " + Package.Version + "    ·    Без публикации в каталоге", ForeColor=Color.Silver};
        note.SetBounds(28,315,464,32);
        Controls.Add(note);
        AllowDrop = true;
        DragEnter += (o,e) => { if (e.Data.GetDataPresent(DataFormats.FileDrop)) e.Effect = DragDropEffects.Copy; };
        DragDrop += (o,e) => Run(() => OpenPackage(((string[])e.Data.GetData(DataFormats.FileDrop))[0]));
        Shown += delegate {
            string bundled = Path.Combine(Application.StartupPath, "Filter4K.xpi");
            if (args.Length == 1) Run(() => OpenPackage(args[0]));
            else if (File.Exists(bundled)) Run(() => OpenPackage(bundled));
            else if (File.Exists(Package.Signed)) Run(() => OpenPackage(Package.Signed));
        };
    }

    Button ActionButton(string text, int y)
    {
        var b = new Button {Text=text, FlatStyle=FlatStyle.Flat, Cursor=Cursors.Hand};
        b.SetBounds(28,y,464,44);
        b.FlatAppearance.BorderColor = Color.DimGray;
        Controls.Add(b);
        return b;
    }

    void Run(Action action)
    {
        try { action(); }
        catch (Exception e) { MessageBox.Show(this,e.Message,Text,MessageBoxButtons.OK,MessageBoxIcon.Warning); }
    }

    bool FindZen()
    {
        if (File.Exists(zen)) return true;
        foreach (var hive in new[] { Registry.CurrentUser, Registry.LocalMachine })
        using (var key = hive.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\App Paths\zen.exe"))
        {
            if (key == null) continue;
            zen = Convert.ToString(key.GetValue("")).Trim('"');
            if (File.Exists(zen)) return true;
        }
        using (var dialog = new OpenFileDialog {Title="Укажите Zen Browser", Filter="Zen Browser|zen.exe"})
        {
            if (dialog.ShowDialog(this) != DialogResult.OK) return false;
            zen = dialog.FileName;
            return true;
        }
    }

    void Sign()
    {
        if (!FindZen()) return;
        string file = Package.Export();
        Process.Start(zen, "-new-tab " + Portal);
        Process.Start("explorer.exe", "/select,\"" + file + "\"");
    }

    void Install()
    {
        using (var dialog = new OpenFileDialog {Title="Подписанный Filter4K", Filter="Расширение Firefox|*.xpi"})
            if (dialog.ShowDialog(this) == DialogResult.OK) OpenPackage(dialog.FileName);
    }

    void OpenPackage(string path)
    {
        Package.Import(path);
        if (!FindZen()) return;
        Process.Start(zen, "-new-tab \"" + new Uri(Package.Signed).AbsoluteUri + "\"");
        message.Text = "Подтвердите установку в Zen. После подтверждения обновите вкладки с видео. Расширение останется в браузере после перезапуска.";
        install.Text = "Выбрать другой XPI";
    }
}
