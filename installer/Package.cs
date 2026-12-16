using System;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Reflection;
using System.Security.Cryptography;

internal static class Package
{
    internal const string Version = "0.1.0";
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

    // Zen validates the signature. Match the payload before offering it to Zen.
    internal static void Import(string path)
    {
        Directory.CreateDirectory(Folder);
        using (var input = File.OpenRead(path))
        using (var xpi = new ZipArchive(input, ZipArchiveMode.Read, true))
        using (var original = new ZipArchive(Embedded()))
        {
            var files = xpi.Entries.Where(e => !e.FullName.StartsWith("META-INF/", StringComparison.OrdinalIgnoreCase)
                && e.Name.Length > 0).ToDictionary(e => e.FullName);
            if (xpi.GetEntry("META-INF/mozilla.rsa") == null || files.Count != original.Entries.Count ||
                original.Entries.Any(e => !files.ContainsKey(e.FullName) || files[e.FullName].Length != e.Length ||
                    !Hash(e).SequenceEqual(Hash(files[e.FullName]))))
                throw new InvalidDataException("Нужен подписанный Mozilla файл Filter4K " + Version + " (.xpi) с тем же содержимым.");
            if (!String.Equals(Path.GetFullPath(path), Signed, StringComparison.OrdinalIgnoreCase))
            {
                input.Position = 0;
                using (var output = File.Create(Signed)) input.CopyTo(output);
            }
        }
    }
}
