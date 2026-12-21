using System;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Reflection;
using System.Security.Cryptography;
using System.Text.RegularExpressions;

internal static class Package
{
    internal const string Version = "0.1.1";
    internal static readonly string Folder = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Filter4K", Version);
    internal static readonly string Signed = Path.Combine(Folder, "Filter4K.xpi");

    static Stream Embedded()
    {
        return Assembly.GetExecutingAssembly().GetManifestResourceStream("Filter4K.zip");
    }

    internal static string Export()
    {
        Directory.CreateDirectory(Folder);
        string file = Path.Combine(Folder, "Filter4K-" + Version + ".zip");
        using (var source = Embedded())
        using (var output = File.Create(file)) source.CopyTo(output);
        return file;
    }

    static byte[] Hash(ZipArchiveEntry entry)
    {
        using (var sha = SHA256.Create())
        using (var input = entry.Open()) return sha.ComputeHash(input);
    }

    static string Name(ZipArchiveEntry entry)
    {
        // .NET Framework writes Windows separators into ZIP names; AMO uses forward slashes.
        return entry.FullName.Replace('\\', '/');
    }

    static string Text(ZipArchiveEntry entry)
    {
        using (var reader = new StreamReader(entry.Open())) return reader.ReadToEnd();
    }

    static string Field(string manifest, string name)
    {
        var match = Regex.Match(manifest, "\"" + name + "\"\\s*:\\s*\"([^\"]+)\"");
        return match.Success ? match.Groups[1].Value : null;
    }

    // AMO re-serializes manifest.json, so its bytes differ from the submitted ZIP.
    static bool Matches(ZipArchiveEntry original, ZipArchiveEntry signed)
    {
        if (original.FullName != "manifest.json")
            return original.Length == signed.Length && Hash(original).SequenceEqual(Hash(signed));
        string a = Text(original), b = Text(signed);
        return Field(a, "version") == Field(b, "version") && Field(a, "id") == Field(b, "id");
    }

    // Zen validates the signature. Match the payload before offering it to Zen.
    internal static void Import(string path)
    {
        Directory.CreateDirectory(Folder);
        using (var input = File.OpenRead(path))
        using (var xpi = new ZipArchive(input, ZipArchiveMode.Read, true))
        using (var original = new ZipArchive(Embedded()))
        {
            var files = xpi.Entries.Where(e => !e.FullName.StartsWith("META-INF/", StringComparison.OrdinalIgnoreCase)
                && e.Name.Length > 0).ToDictionary(Name);
            if (xpi.GetEntry("META-INF/mozilla.rsa") == null || files.Count != original.Entries.Count ||
                original.Entries.Any(e => !files.ContainsKey(Name(e)) || !Matches(e, files[Name(e)])))
                throw new InvalidDataException("Нужен подписанный Mozilla файл Filter4K " + Version + " (.xpi) с тем же содержимым.");
            if (!String.Equals(Path.GetFullPath(path), Signed, StringComparison.OrdinalIgnoreCase))
            {
                input.Position = 0;
                using (var output = File.Create(Signed)) input.CopyTo(output);
            }
        }
    }
}
