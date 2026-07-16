using System.Net;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace NightingaleSilence.NSArmoire.Helper;

internal sealed class LocalHttpServer
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        WriteIndented = false,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull
    };

    private readonly HttpListener listener = new();
    private readonly SnapshotService snapshotService;
    private readonly int port;
    private readonly IReadOnlySet<string> additionalAllowedOrigins;
    private readonly string webRoot;

    public event Action? ShutdownRequested;

    public LocalHttpServer(
        SnapshotService snapshotService,
        int port,
        IReadOnlySet<string> additionalAllowedOrigins,
        string webRoot)
    {
        this.snapshotService = snapshotService;
        this.port = port;
        this.additionalAllowedOrigins = additionalAllowedOrigins;
        this.webRoot = Path.GetFullPath(webRoot);
    }

    public void Run()
    {
        var prefix = $"http://127.0.0.1:{port}/";
        listener.Prefixes.Add(prefix);
        listener.Start();

        Console.WriteLine($"NSArmoire Butler listening on {prefix}");
        Console.WriteLine($"NSArmoire workbench root: {webRoot}");
        Console.WriteLine("Press Ctrl+C to stop.");

        while (listener.IsListening)
        {
            HttpListenerContext context;
            try
            {
                context = listener.GetContext();
            }
            catch (HttpListenerException error) when (!listener.IsListening || error.ErrorCode == 995)
            {
                break;
            }

            _ = Task.Run(() => HandleRequest(context));
        }
    }

    public void Stop()
    {
        listener.Stop();
        listener.Close();
    }

    private async Task HandleRequest(HttpListenerContext context)
    {
        var shouldStop = false;

        try
        {
            AddCorsHeaders(context);

            if (context.Request.HttpMethod == "OPTIONS")
            {
                context.Response.StatusCode = 204;
                return;
            }

            var path = context.Request.Url?.AbsolutePath ?? "/";
            switch (path)
            {
                case "/health" when context.Request.HttpMethod == "GET":
                    await WriteJson(context, snapshotService.GetHealth());
                    break;
                case "/processes" when context.Request.HttpMethod == "GET":
                    await WriteJson(context, snapshotService.GetProcesses());
                    break;
                case "/probe" when context.Request.HttpMethod == "GET":
                    await WriteJson(context, snapshotService.GetProbe());
                    break;
                case "/catalog" when context.Request.HttpMethod == "GET":
                    await WriteRawJson(context, snapshotService.GetCatalogJson());
                    break;
                case "/process/select" when context.Request.HttpMethod == "POST":
                    var request = await ReadJsonBody<ProcessSelectRequest>(context);
                    if (request is null || request.Pid <= 0)
                    {
                        throw new HelperRequestException("invalid_request", "请选择有效的游戏进程", 400);
                    }

                    await WriteJson(context, snapshotService.SelectProcess(request.Pid));
                    break;
                case "/retainer-cache/clear" when context.Request.HttpMethod == "POST":
                    await WriteJson(context, snapshotService.ClearRetainerCache());
                    break;
                case "/snapshot" when context.Request.HttpMethod is "GET" or "POST":
                case "/snapshot/refresh" when context.Request.HttpMethod == "POST":
                    await WriteJson(context, snapshotService.GetSnapshot());
                    break;
                case "/shutdown" when context.Request.HttpMethod == "POST":
                    await WriteJson(context, new HelperShutdownResult(true));
                    shouldStop = true;
                    break;
                default:
                    if (!await TryWriteStaticFile(context, path))
                    {
                        await WriteJson(
                            context,
                            new HelperError("not_found", "资源不存在"),
                            statusCode: 404);
                    }
                    break;
            }
        }
        catch (HelperRequestException error)
        {
            await WriteJson(
                context,
                new HelperError(error.Code, error.Message),
                statusCode: error.StatusCode);
        }
        catch
        {
            await WriteJson(
                context,
                new HelperError("internal_error", "本地助手处理请求失败"),
                statusCode: 500);
        }
        finally
        {
            context.Response.Close();

            if (shouldStop)
            {
                _ = Task.Run(() =>
                {
                    try
                    {
                        ShutdownRequested?.Invoke();
                    }
                    finally
                    {
                        try
                        {
                            Stop();
                        }
                        finally
                        {
                            Environment.Exit(0);
                        }
                    }
                });
            }
        }
    }

    private async Task<bool> TryWriteStaticFile(HttpListenerContext context, string requestPath)
    {
        if (context.Request.HttpMethod is not ("GET" or "HEAD"))
        {
            return false;
        }

        string relativePath;
        try
        {
            relativePath = Uri.UnescapeDataString(requestPath)
                .TrimStart('/')
                .Replace('/', Path.DirectorySeparatorChar);
        }
        catch (UriFormatException)
        {
            return false;
        }

        if (string.IsNullOrWhiteSpace(relativePath))
        {
            relativePath = "index.html";
        }

        var candidatePath = Path.GetFullPath(Path.Combine(webRoot, relativePath));
        var webRootPrefix = webRoot.TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar)
            + Path.DirectorySeparatorChar;

        if (!candidatePath.StartsWith(webRootPrefix, StringComparison.OrdinalIgnoreCase))
        {
            return false;
        }

        if (Directory.Exists(candidatePath))
        {
            candidatePath = Path.Combine(candidatePath, "index.html");
        }

        if (!File.Exists(candidatePath) && string.IsNullOrEmpty(Path.GetExtension(relativePath)))
        {
            candidatePath = Path.Combine(webRoot, "index.html");
        }

        if (!File.Exists(candidatePath))
        {
            return false;
        }

        var file = new FileInfo(candidatePath);
        context.Response.StatusCode = 200;
        context.Response.ContentType = GetContentType(file.Extension);
        context.Response.ContentLength64 = file.Length;
        context.Response.Headers["X-Content-Type-Options"] = "nosniff";
        context.Response.Headers["Cache-Control"] =
            requestPath.StartsWith("/assets/", StringComparison.OrdinalIgnoreCase)
                ? "public, max-age=31536000, immutable"
                : "no-cache";

        if (context.Request.HttpMethod == "HEAD")
        {
            return true;
        }

        await using var stream = File.OpenRead(candidatePath);
        await stream.CopyToAsync(context.Response.OutputStream);
        return true;
    }

    private void AddCorsHeaders(HttpListenerContext context)
    {
        var origin = context.Request.Headers["Origin"];
        if (!string.IsNullOrWhiteSpace(origin) && IsAllowedOrigin(origin))
        {
            context.Response.Headers["Access-Control-Allow-Origin"] = origin;
            context.Response.Headers["Vary"] = "Origin";
        }

        context.Response.Headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
        context.Response.Headers["Access-Control-Allow-Headers"] = "Content-Type";

        if (context.Request.Headers["Access-Control-Request-Private-Network"] == "true")
        {
            context.Response.Headers["Access-Control-Allow-Private-Network"] = "true";
        }
    }

    private static async Task<T?> ReadJsonBody<T>(HttpListenerContext context)
    {
        if (!context.Request.HasEntityBody)
        {
            return default;
        }

        using var reader = new StreamReader(
            context.Request.InputStream,
            context.Request.ContentEncoding ?? Encoding.UTF8);
        var body = await reader.ReadToEndAsync();

        if (body.Length > 4096)
        {
            throw new HelperRequestException("request_too_large", "请求内容过大", 413);
        }

        try
        {
            return JsonSerializer.Deserialize<T>(body, JsonOptions);
        }
        catch (JsonException)
        {
            throw new HelperRequestException("invalid_json", "请求 JSON 无法解析", 400);
        }
    }

    private bool IsAllowedOrigin(string origin)
    {
        if (additionalAllowedOrigins.Contains(origin))
        {
            return true;
        }

        return Uri.TryCreate(origin, UriKind.Absolute, out var uri)
            && uri.Host is "localhost" or "127.0.0.1" or "::1";
    }

    private static string GetContentType(string extension)
    {
        return extension.ToLowerInvariant() switch
        {
            ".css" => "text/css; charset=utf-8",
            ".html" => "text/html; charset=utf-8",
            ".ico" => "image/x-icon",
            ".jpg" or ".jpeg" => "image/jpeg",
            ".js" or ".mjs" => "text/javascript; charset=utf-8",
            ".json" or ".map" => "application/json; charset=utf-8",
            ".otf" => "font/otf",
            ".png" => "image/png",
            ".svg" => "image/svg+xml",
            ".ttf" => "font/ttf",
            ".txt" => "text/plain; charset=utf-8",
            ".webp" => "image/webp",
            ".woff" => "font/woff",
            ".woff2" => "font/woff2",
            _ => "application/octet-stream"
        };
    }

    private static async Task WriteJson(HttpListenerContext context, object payload, int statusCode = 200)
    {
        var bytes = JsonSerializer.SerializeToUtf8Bytes(payload, JsonOptions);
        context.Response.StatusCode = statusCode;
        context.Response.ContentType = "application/json; charset=utf-8";
        context.Response.ContentLength64 = bytes.Length;
        context.Response.Headers["Cache-Control"] = "no-store";
        await context.Response.OutputStream.WriteAsync(bytes);
    }

    private static async Task WriteRawJson(HttpListenerContext context, byte[] bytes, int statusCode = 200)
    {
        context.Response.StatusCode = statusCode;
        context.Response.ContentType = "application/json; charset=utf-8";
        context.Response.ContentLength64 = bytes.Length;
        context.Response.Headers["Cache-Control"] = "no-store";
        await context.Response.OutputStream.WriteAsync(bytes);
    }
}
