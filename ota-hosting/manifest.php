<?php
/**
 * SolfaBook self-hosted Expo Updates manifest endpoint.
 * Compatible with Expo Updates Protocol v1 JSON responses.
 * The signed manifest bytes are returned unchanged; the private key never reaches the host.
 */

declare(strict_types=1);

function ota_respond(int $status, string $message): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: private, no-store, max-age=0');
    header('X-Content-Type-Options: nosniff');
    echo json_encode(['error' => $message], JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

function ota_read_header(string $serverKey): string
{
    $value = $_SERVER[$serverKey] ?? '';
    if (!is_string($value)) {
        return '';
    }
    return trim($value);
}

function ota_accepts_json(string $accept): ?string
{
    if ($accept === '') {
        return null;
    }

    $candidates = [];
    foreach (explode(',', strtolower($accept)) as $index => $item) {
        $parts = array_map('trim', explode(';', $item));
        $mediaType = array_shift($parts) ?? '';
        $quality = 1.0;

        foreach ($parts as $parameter) {
            if (preg_match('/^q\s*=\s*(.+)$/', $parameter, $matches) === 1) {
                $rawQuality = trim($matches[1], " \"\t");
                if (!is_numeric($rawQuality)) {
                    $quality = 0.0;
                    break;
                }
                $quality = (float)$rawQuality;
                if ($quality < 0.0 || $quality > 1.0) {
                    $quality = 0.0;
                }
                break;
            }
        }

        if ($quality <= 0.0) {
            continue;
        }

        if ($mediaType === 'application/expo+json') {
            $candidates[] = ['type' => 'application/expo+json', 'quality' => $quality, 'index' => $index];
        } elseif ($mediaType === 'application/json' || $mediaType === 'application/*' || $mediaType === '*/*') {
            $candidates[] = ['type' => 'application/json', 'quality' => $quality, 'index' => $index];
        }
    }

    if ($candidates === []) {
        return null;
    }

    usort($candidates, static function (array $left, array $right): int {
        if ($left['quality'] === $right['quality']) {
            return $left['index'] <=> $right['index'];
        }
        return $left['quality'] < $right['quality'] ? 1 : -1;
    });

    return $candidates[0]['type'];
}

function ota_valid_signature_expectation(string $header): bool
{
    if ($header === '') {
        return false;
    }

    $hasSignature = preg_match('/(?:^|,)\s*sig(?:\s*=\s*\?1)?\s*(?:,|$)/i', $header) === 1;
    $hasKeyId = preg_match('/(?:^|,)\s*keyid="main"\s*(?:,|$)/i', $header) === 1;
    $hasAlgorithm = preg_match('/(?:^|,)\s*alg="rsa-v1_5-sha256"\s*(?:,|$)/i', $header) === 1;

    return $hasSignature && $hasKeyId && $hasAlgorithm;
}

function ota_valid_channel(string $channel): bool
{
    return preg_match('/^[a-z0-9][a-z0-9._-]{0,63}$/i', $channel) === 1;
}

function ota_valid_release_id(string $releaseId): bool
{
    return preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i', $releaseId) === 1;
}

function ota_load_json_file(string $path): ?array
{
    if (!is_file($path) || !is_readable($path)) {
        return null;
    }

    $contents = file_get_contents($path);
    if ($contents === false || $contents === '') {
        return null;
    }

    $decoded = json_decode($contents, true);
    return is_array($decoded) && json_last_error() === JSON_ERROR_NONE ? $decoded : null;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    header('Allow: GET');
    ota_respond(405, 'Only GET requests are supported.');
}

$protocolVersion = ota_read_header('HTTP_EXPO_PROTOCOL_VERSION');
if ($protocolVersion !== '1') {
    ota_respond(406, 'Unsupported Expo Updates protocol version. Expected protocol version 1.');
}

$responseContentType = ota_accepts_json(ota_read_header('HTTP_ACCEPT'));
if ($responseContentType === null) {
    ota_respond(406, 'The requested Accept header is not supported. Use application/json or application/expo+json.');
}

$platform = strtolower(ota_read_header('HTTP_EXPO_PLATFORM'));
if (!in_array($platform, ['android', 'ios'], true)) {
    ota_respond(400, 'Invalid expo-platform header. Expected android or ios.');
}

$runtimeVersion = ota_read_header('HTTP_EXPO_RUNTIME_VERSION');
if ($runtimeVersion === '' || strlen($runtimeVersion) > 128 || preg_match('/[\r\n]/', $runtimeVersion)) {
    ota_respond(400, 'Missing or invalid expo-runtime-version header.');
}

$channel = ota_read_header('HTTP_EXPO_CHANNEL_NAME');
if ($channel === '' || !ota_valid_channel($channel)) {
    ota_respond(400, 'Missing or invalid expo-channel-name header.');
}

$expectedSignature = ota_read_header('HTTP_EXPO_EXPECT_SIGNATURE');
if (!ota_valid_signature_expectation($expectedSignature)) {
    ota_respond(400, 'A valid expo-expect-signature header for keyid main and rsa-v1_5-sha256 is required.');
}

$root = __DIR__;
$pointer = ota_load_json_file($root . '/current.json');
if ($pointer === null) {
    ota_respond(503, 'No valid OTA release pointer is currently published.');
}

$releaseId = (string)($pointer['releaseId'] ?? '');
$pointerRuntime = (string)($pointer['runtimeVersion'] ?? '');
$pointerChannel = (string)($pointer['channel'] ?? '');
$platforms = $pointer['platforms'] ?? null;

if (!ota_valid_release_id($releaseId) || $pointerRuntime === '' || !ota_valid_channel($pointerChannel) || !is_array($platforms)) {
    ota_respond(503, 'The published OTA release pointer is invalid.');
}

if ($pointerRuntime !== $runtimeVersion || $pointerChannel !== $channel || !in_array($platform, $platforms, true)) {
    ota_respond(404, 'No update is available for this platform, runtime version and channel.');
}

$platformDirectory = $root . '/releases/' . $releaseId . '/' . $platform;
$manifestPath = $platformDirectory . '/manifest.json';
$signaturePath = $platformDirectory . '/manifest.sig';

if (!is_file($manifestPath) || !is_readable($manifestPath) || !is_file($signaturePath) || !is_readable($signaturePath)) {
    ota_respond(503, 'The selected release manifest or signature is missing.');
}

$manifestBytes = file_get_contents($manifestPath);
$signatureBase64 = trim((string)file_get_contents($signaturePath));
if ($manifestBytes === false || $manifestBytes === '' || $signatureBase64 === '' || base64_decode($signatureBase64, true) === false) {
    ota_respond(503, 'The selected release manifest or signature is invalid.');
}

$manifest = json_decode($manifestBytes, true);
if (!is_array($manifest) || json_last_error() !== JSON_ERROR_NONE) {
    ota_respond(503, 'The selected release manifest is not valid JSON.');
}

if (($manifest['id'] ?? '') !== $releaseId || ($manifest['runtimeVersion'] ?? '') !== $runtimeVersion || ($manifest['metadata']['channel'] ?? '') !== $channel || ($manifest['metadata']['platform'] ?? '') !== $platform) {
    ota_respond(503, 'The selected release manifest does not match the active pointer.');
}

// The signature is calculated over the exact bytes stored in manifest.json.
// Do not decode and re-encode this payload before returning it to Expo Updates.
$escapedSignature = str_replace(['\\', '"'], ['\\\\', '\\"'], $signatureBase64);

http_response_code(200);
header('Content-Type: ' . $responseContentType . '; charset=utf-8');
header('expo-protocol-version: 1');
header('expo-sfv-version: 0');
header('expo-manifest-filters: channel="' . $channel . '"');
header('expo-signature: sig="' . $escapedSignature . '", keyid="main", alg="rsa-v1_5-sha256"');
header('Cache-Control: private, no-store, max-age=0');
header('Vary: Accept, expo-platform, expo-runtime-version, expo-channel-name, expo-protocol-version, expo-expect-signature');
header('X-Content-Type-Options: nosniff');
echo $manifestBytes;
