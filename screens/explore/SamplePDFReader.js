import React, {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';

import {
    ActivityIndicator,
    Pressable,
    StyleSheet,
    Text,
    View,
} from 'react-native';

import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import * as FileSystem from 'expo-file-system/legacy';
import { useTranslation } from 'react-i18next';

import { useNewStyles } from '../../styles/NewStyles';
import { useAppTheme } from '../../context/ThemeProvider';
import { dlUrl } from '../../services/URL';
import { CaptureProtection } from '../../helpers/CaptureProtection';

const PDF_JS_VERSION = '3.11.174';

const PDF_JS_BASE_URL =
    `https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDF_JS_VERSION}`;

const PDF_JS_URL =
    `${PDF_JS_BASE_URL}/legacy/build/pdf.min.js`;

const PDF_WORKER_URL =
    `${PDF_JS_BASE_URL}/legacy/build/pdf.worker.min.js`;

const PDF_CMAP_URL =
    `${PDF_JS_BASE_URL}/cmaps/`;

const PDF_STANDARD_FONTS_URL =
    `${PDF_JS_BASE_URL}/standard_fonts/`;

/*
 * اندازه واقعی فایل بر اساس بایت خوانده می‌شود.
 * Base64 خروجی کمی بزرگ‌تر خواهد بود.
 */
const PDF_CHUNK_SIZE = 128 * 1024;

const PDF_VIEWER_HTML = `
<!doctype html>
<html lang="fa">
<head>
    <meta charset="UTF-8" />

    <meta
        name="viewport"
        content="width=device-width, initial-scale=1, maximum-scale=4, user-scalable=yes"
    />

    <style>
        * {
            box-sizing: border-box;
            -webkit-tap-highlight-color: transparent;
        }

        html,
        body {
            width: 100%;
            min-height: 100%;
            margin: 0;
            padding: 0;

            background: #e9e9e9;

            font-family:
                Tahoma,
                Arial,
                sans-serif;
        }

        body {
            overflow-x: auto;
            overflow-y: auto;
            overscroll-behavior: none;
        }

        #toolbar {
            position: sticky;
            top: 0;
            z-index: 1000;

            width: 100%;
            height: 56px;

            display: flex;
            align-items: center;
            justify-content: space-between;

            padding: 8px 12px;

            direction: rtl;

            color: #ffffff;
            background: rgba(26, 26, 26, 0.98);

            box-shadow:
                0 2px 8px rgba(0, 0, 0, 0.25);
        }

        #page-information {
            min-width: 90px;

            direction: rtl;

            font-size: 13px;
            text-align: right;
            white-space: nowrap;
        }

        #zoom-controls {
            display: flex;
            align-items: center;
            justify-content: center;

            gap: 8px;

            direction: ltr;
        }

        .zoom-button {
            width: 40px;
            height: 38px;

            display: flex;
            align-items: center;
            justify-content: center;

            margin: 0;
            padding: 0;

            border: 0;
            border-radius: 8px;

            color: #222222;
            background: #ffffff;

            font-family: Arial, sans-serif;
            font-size: 23px;
            font-weight: 700;
        }

        .zoom-button:disabled {
            opacity: 0.45;
        }

        #zoom-value {
            min-width: 58px;

            direction: ltr;

            font-size: 13px;
            text-align: center;
        }

        /*
         * جهت بخش PDF حتماً LTR می‌ماند.
         * RTL کردن Canvas می‌تواند موقعیت صفحات را خراب کند.
         */
        #pdf-container {
            width: 100%;

            padding:
                10px
                8px
                32px;

            direction: ltr;
        }

        .pdf-page {
            display: table;

            margin:
                0
                auto
                12px;

            overflow: hidden;

            direction: ltr;

            background: #ffffff;
            border-radius: 3px;

            box-shadow:
                0 3px 12px rgba(0, 0, 0, 0.20);
        }

        canvas {
            display: block;

            direction: ltr;

            background: #ffffff;

            image-rendering: auto;
        }

        #status-container {
            position: fixed;
            top: 56px;
            right: 0;
            bottom: 0;
            left: 0;
            z-index: 900;

            display: flex;
            align-items: center;
            justify-content: center;

            padding: 24px;

            direction: rtl;

            color: #444444;
            background: #e9e9e9;

            font-size: 14px;
            line-height: 1.8;
            text-align: center;
        }

        #status-container.hidden {
            display: none;
        }

        #error-box {
            width: 100%;
            max-width: 420px;

            padding: 16px;

            direction: rtl;

            color: #b42318;
            background: #fff4f2;

            border:
                1px
                solid
                #f1b7b1;

            border-radius: 10px;

            line-height: 1.9;
            text-align: center;
        }
    </style>

    <script>
        function sendToNative(type, payload) {
            if (!window.ReactNativeWebView) {
                return;
            }

            window.ReactNativeWebView.postMessage(
                JSON.stringify({
                    type: type,
                    payload: payload || null
                })
            );
        }

        window.onerror = function (
            message,
            source,
            line,
            column,
            error
        ) {
            var details = {
                message: String(
                    message || 'خطای نامشخص در WebView'
                ),
                source: source || '',
                line: line || 0,
                column: column || 0,
                stack: error && error.stack
                    ? String(error.stack)
                    : ''
            };

            // A cross-origin "Script error." has no useful details.
            // It does not, by itself, prove that PDF rendering failed.
            // Real PDF.js load/render failures are reported separately.
            if (
                details.message === 'Script error.' &&
                !details.source &&
                details.line === 0
            ) {
                sendToNative('SCRIPT_WARNING', details);
                return;
            }

            sendToNative('ERROR', details);
        };

        window.onunhandledrejection = function (event) {
            var reason =
                event && event.reason;

            sendToNative('ERROR', {
                message:
                    reason && reason.message
                        ? String(reason.message)
                        : String(
                            reason ||
                            'خطای نامشخص در پردازش PDF'
                        )
            });
        };
    </script>

    <script
        src="${PDF_JS_URL}"
        crossorigin="anonymous"
        onerror="sendToNative('ERROR', { message: 'کتابخانه PDF.js بارگذاری نشد.' })"
    ></script>
</head>

<body>
    <div id="toolbar">
        <div id="page-information">
            تعداد صفحات:
            <span id="total-pages">0</span>
        </div>

        <div id="zoom-controls">
            <button
                id="zoom-out"
                class="zoom-button"
                type="button"
            >
                −
            </button>

            <span id="zoom-value">
                100%
            </span>

            <button
                id="zoom-in"
                class="zoom-button"
                type="button"
            >
                +
            </button>
        </div>
    </div>

    <div id="status-container">
        در حال آماده‌سازی نمایشگر PDF...
    </div>

    <div id="pdf-container"></div>

    <script>
        (function () {
            var pdfDocument = null;

            var receivedChunks = [];
            var receivedChunkCount = 0;
            var expectedChunkCount = 0;

            var currentZoom = 1;
            var renderGeneration = 0;
            var resizeTimer = null;

            var pdfContainer =
                document.getElementById(
                    'pdf-container'
                );

            var statusContainer =
                document.getElementById(
                    'status-container'
                );

            var totalPagesElement =
                document.getElementById(
                    'total-pages'
                );

            var zoomValueElement =
                document.getElementById(
                    'zoom-value'
                );

            var zoomInButton =
                document.getElementById(
                    'zoom-in'
                );

            var zoomOutButton =
                document.getElementById(
                    'zoom-out'
                );

            function showStatus(message) {
                statusContainer.textContent =
                    String(message);

                statusContainer.classList.remove(
                    'hidden'
                );
            }

            function hideStatus() {
                statusContainer.classList.add(
                    'hidden'
                );
            }

            function showError(message) {
                statusContainer.innerHTML = '';

                var errorBox =
                    document.createElement('div');

                errorBox.id =
                    'error-box';

                errorBox.textContent =
                    String(message);

                statusContainer.appendChild(
                    errorBox
                );

                statusContainer.classList.remove(
                    'hidden'
                );

                sendToNative('ERROR', {
                    message:
                        String(message)
                });
            }

            function base64ToBytes(base64Value) {
                var binaryString =
                    window.atob(base64Value);

                var bytes =
                    new Uint8Array(
                        binaryString.length
                    );

                var index;

                for (
                    index = 0;
                    index < binaryString.length;
                    index += 1
                ) {
                    bytes[index] =
                        binaryString.charCodeAt(
                            index
                        );
                }

                return bytes;
            }

            function mergeByteChunks(chunks) {
                var totalLength = 0;
                var offset = 0;
                var index;

                for (
                    index = 0;
                    index < chunks.length;
                    index += 1
                ) {
                    totalLength +=
                        chunks[index].length;
                }

                var result =
                    new Uint8Array(totalLength);

                for (
                    index = 0;
                    index < chunks.length;
                    index += 1
                ) {
                    result.set(
                        chunks[index],
                        offset
                    );

                    offset +=
                        chunks[index].length;
                }

                return result;
            }

            // Keep only nearby pages as bitmaps. All other pages retain their
            // original-sized placeholders so scrolling and zoom stay stable.
            var pageSlots = [];
            var sampleRenderTask = null;
            var sampleRenderRunning = false;
            var sampleRenderRequested = false;
            var sampleReadyGeneration = -1;
            var sampleFailedGeneration = -1;
            var sampleLayoutRunning = false;
            var sampleRenderTimer = null;
            var sampleLayoutQueue = Promise.resolve();
            var MAX_SAMPLE_PIXELS = 6 * 1024 * 1024;
            var MAX_SAMPLE_PAGE_PIXELS = 2 * 1024 * 1024;

            function getOutputScale(viewport, budget) {
                var width = Math.max(1, viewport.width);
                var height = Math.max(1, viewport.height);
                return Math.min(
                    Math.max(1, window.devicePixelRatio || 1),
                    Math.sqrt(budget / (width * height)),
                    4096 / width,
                    4096 / height
                );
            }

            function selectSampleSlots(slots, top, bottom) {
                var visible = [];
                var closest = null;
                var closestDistance = Infinity;
                var center = (top + bottom) / 2;
                slots.forEach(function (slot) {
                    var rect = slot.wrapper.getBoundingClientRect();
                    if (rect.bottom > top && rect.top < bottom) visible.push(slot);
                    var distance = Math.abs((rect.top + rect.bottom) / 2 - center);
                    if (distance < closestDistance) {
                        closest = slot;
                        closestDistance = distance;
                    }
                });
                if (!visible.length && closest) visible.push(closest);
                // One nearby page on either side, but never eagerly render the entire document.
                var first = visible[0];
                var last = visible[visible.length - 1];
                var result = visible.slice();
                if (first && slots[first.number - 2]) result.push(slots[first.number - 2]);
                if (last && slots[last.number]) result.push(slots[last.number]);
                return result;
            }

            function releaseSampleSlot(slot) {
                if (slot.canvas) {
                    slot.canvas.remove();
                    slot.canvas.width = 0;
                    slot.canvas.height = 0;
                    slot.canvas = null;
                }
                if (slot.page) {
                    slot.page.cleanup();
                    slot.page = null;
                }
            }

            function scheduleSampleRender() {
                clearTimeout(sampleRenderTimer);
                sampleRenderTimer = setTimeout(function () {
                    renderVisibleSamplePages();
                }, 80);
            }

            async function renderVisibleSamplePages() {
                if (sampleLayoutRunning || !pageSlots.length) return;
                if (sampleRenderRunning) {
                    sampleRenderRequested = true;
                    return;
                }
                sampleRenderRunning = true;
                sampleRenderRequested = false;
                var generation = renderGeneration;
                try {
                    var visual = window.visualViewport;
                    var top = visual ? visual.offsetTop : 0;
                    var bottom = top + (visual ? visual.height : window.innerHeight);
                    var wanted = selectSampleSlots(pageSlots, top, bottom);
                    if (!wanted.length) return;
                    var keep = new Set(wanted);
                    var budget = Math.min(MAX_SAMPLE_PAGE_PIXELS,
                        Math.floor(MAX_SAMPLE_PIXELS / wanted.length));

                    // Release distant pages and any over-budget old bitmaps before
                    // allocating new ones, including when many small pages are visible.
                    pageSlots.forEach(function (slot) {
                        if (!keep.has(slot) ||
                            (slot.canvas && slot.canvas.width * slot.canvas.height > budget)) {
                            releaseSampleSlot(slot);
                        }
                    });

                    for (var index = 0; index < wanted.length; index += 1) {
                        var slot = wanted[index];
                        if (generation !== renderGeneration || sampleRenderRequested) break;
                        if (slot.canvas) continue;

                        var page = await pdfDocument.getPage(slot.number);
                        if (generation !== renderGeneration || sampleRenderRequested) {
                            page.cleanup();
                            break;
                        }
                        slot.page = page;
                        var viewport = page.getViewport({ scale: slot.scale });
                        var output = getOutputScale(viewport, budget);
                        var canvas = document.createElement('canvas');
                        var installed = false;
                        try {
                            canvas.width = Math.max(1, Math.floor(viewport.width * output));
                            canvas.height = Math.max(1, Math.floor(viewport.height * output));
                            canvas.style.width = slot.width + 'px';
                            canvas.style.height = slot.height + 'px';
                            var context = canvas.getContext('2d', { alpha: false });
                            if (!context) throw new Error('Canvas در WebView در دسترس نیست.');
                            var tx = canvas.width / viewport.width;
                            var ty = canvas.height / viewport.height;
                            sampleRenderTask = page.render({
                                canvasContext: context,
                                viewport: viewport,
                                transform: [tx, 0, 0, ty, 0, 0]
                            });
                            try {
                                await sampleRenderTask.promise;
                            } catch (error) {
                                if (generation !== renderGeneration || error.name === 'RenderingCancelledException') throw error;
                                // A recoverable raster error gets one smaller retry.
                                canvas.width = Math.max(1, Math.floor(canvas.width * 0.6));
                                canvas.height = Math.max(1, Math.floor(canvas.height * 0.6));
                                tx = canvas.width / viewport.width;
                                ty = canvas.height / viewport.height;
                                sampleRenderTask = page.render({
                                    canvasContext: context, viewport: viewport,
                                    transform: [tx, 0, 0, ty, 0, 0]
                                });
                                await sampleRenderTask.promise;
                            }
                            if (generation !== renderGeneration) break;
                            slot.wrapper.appendChild(canvas);
                            slot.canvas = canvas;
                            installed = true;
                        } finally {
                            sampleRenderTask = null;
                            if (!installed) {
                                canvas.width = 0;
                                canvas.height = 0;
                                releaseSampleSlot(slot);
                            }
                        }
                    }
                    // Signal readiness after a real bitmap exists, even if an
                    // intervening scroll deferred the initial visible render.
                    if (generation === renderGeneration && sampleReadyGeneration !== generation &&
                        sampleFailedGeneration !== generation &&
                        wanted.some(function (slot) { return !!slot.canvas; })) {
                        sampleReadyGeneration = generation;
                        hideStatus();
                        sendToNative('RENDERED', { pages: pdfDocument.numPages });
                    }
                } catch (error) {
                    if (generation === renderGeneration && error.name !== 'RenderingCancelledException') {
                        sampleFailedGeneration = generation;
                        console.error('PDF visible page render error:', error);
                        showError(error.message || 'نمایش PDF ناموفق بود.');
                    }
                } finally {
                    sampleRenderRunning = false;
                    if (sampleRenderRequested && !sampleLayoutRunning) scheduleSampleRender();
                }
            }

            function renderAllPages() {
                if (!pdfDocument) return Promise.resolve();
                var generation = ++renderGeneration;
                sampleLayoutRunning = true;
                clearTimeout(sampleRenderTimer);
                if (sampleRenderTask) sampleRenderTask.cancel();
                // Serialize zoom/resize layout changes and wait for an old
                // render to release its bitmap before replacing placeholders.
                sampleLayoutQueue = sampleLayoutQueue.catch(function () {}).then(async function () {
                    while (sampleRenderRunning) {
                        await new Promise(function (resolve) { setTimeout(resolve, 20); });
                    }
                    if (generation !== renderGeneration) return;
                    var oldHeight = Math.max(document.documentElement.scrollHeight,
                        document.body.scrollHeight, 1);
                    var scrollRatio = window.scrollY / oldHeight;
                    var availableWidth = Math.max(
                        (document.documentElement.clientWidth || window.innerWidth || 320) - 16, 280);
                    zoomInButton.disabled = true;
                    zoomOutButton.disabled = true;
                    showStatus('در حال نمایش صفحات PDF...');
                    try {
                        pageSlots.forEach(releaseSampleSlot);
                        pageSlots = [];
                        pdfContainer.innerHTML = '';
                        var fragment = document.createDocumentFragment();
                        for (var number = 1; number <= pdfDocument.numPages; number += 1) {
                            var page = await pdfDocument.getPage(number);
                            if (generation !== renderGeneration) {
                                page.cleanup();
                                return;
                            }
                            var original = page.getViewport({ scale: 1 });
                            var scale = availableWidth / original.width * currentZoom;
                            var viewport = page.getViewport({ scale: scale });
                            var wrapper = document.createElement('div');
                            wrapper.className = 'pdf-page';
                            var width = Math.max(1, Math.floor(viewport.width));
                            var height = Math.max(1, Math.floor(viewport.height));
                            wrapper.style.width = width + 'px';
                            wrapper.style.height = height + 'px';
                            fragment.appendChild(wrapper);
                            pageSlots.push({ number: number, wrapper: wrapper, scale: scale,
                                width: width, height: height, page: null, canvas: null });
                            page.cleanup();
                        }
                        if (generation !== renderGeneration) return;
                        pdfContainer.appendChild(fragment);
                        var newHeight = Math.max(document.documentElement.scrollHeight,
                            document.body.scrollHeight, 1);
                        window.scrollTo(0, scrollRatio * newHeight);
                        sampleLayoutRunning = false;
                        await renderVisibleSamplePages();
                        if (generation !== renderGeneration) return;
                    } catch (error) {
                        if (generation === renderGeneration) {
                            sampleFailedGeneration = generation;
                            showError(error.message || 'نمایش PDF ناموفق بود.');
                        }
                    } finally {
                        if (generation === renderGeneration) {
                            sampleLayoutRunning = false;
                            zoomInButton.disabled = false;
                            zoomOutButton.disabled = false;
                            scheduleSampleRender();
                        }
                    }
                });
                return sampleLayoutQueue;
            }

            window.addEventListener('scroll', scheduleSampleRender, { passive: true });
            if (window.visualViewport) {
                window.visualViewport.addEventListener('scroll', scheduleSampleRender);
                window.visualViewport.addEventListener('resize', scheduleSampleRender);
            }

            async function openPdf(pdfBytes) {
                try {
                    showStatus(
                        'در حال پردازش فونت‌ها و صفحات PDF...'
                    );

                    var loadingTask =
                        window.pdfjsLib.getDocument({
                            data:
                                pdfBytes,

                            cMapUrl:
                                '${PDF_CMAP_URL}',

                            cMapPacked:
                                true,

                            standardFontDataUrl:
                                '${PDF_STANDARD_FONTS_URL}',

                            useSystemFonts:
                                true,

                            disableFontFace:
                                false,

                            useWorkerFetch:
                                true,

                            stopAtErrors:
                                false,

                            fontExtraProperties:
                                true
                        });

                    loadingTask.onPassword =
                        function () {
                            showError(
                                'این فایل PDF دارای رمز عبور است.'
                            );
                        };

                    pdfDocument =
                        await loadingTask.promise;

                    totalPagesElement.textContent =
                        String(
                            pdfDocument.numPages
                        );

                    await renderAllPages();
                } catch (error) {
                    console.error(
                        'PDF open error:',
                        error
                    );

                    showError(
                        error && error.message
                            ? error.message
                            : 'فایل PDF قابل پردازش نیست.'
                    );
                }
            }

            window.receivePdfChunk = function (
                base64Value,
                chunkIndex,
                totalChunks
            ) {
                try {
                    if (
                        !Number.isInteger(chunkIndex) ||
                        !Number.isInteger(totalChunks) ||
                        chunkIndex < 0 ||
                        totalChunks <= 0 ||
                        chunkIndex >= totalChunks
                    ) {
                        throw new Error(
                            'اطلاعات بخش PDF معتبر نیست.'
                        );
                    }

                    if (
                        expectedChunkCount !==
                            totalChunks ||
                        receivedChunks.length !==
                            totalChunks
                    ) {
                        receivedChunks =
                            new Array(totalChunks);

                        receivedChunkCount =
                            0;

                        expectedChunkCount =
                            totalChunks;
                    }

                    if (
                        !receivedChunks[
                            chunkIndex
                        ]
                    ) {
                        receivedChunks[
                            chunkIndex
                        ] =
                            base64ToBytes(
                                base64Value
                            );

                        receivedChunkCount +=
                            1;
                    }

                    sendToNative(
                        'CHUNK_RECEIVED',
                        {
                            index:
                                chunkIndex
                        }
                    );

                    if (
                        receivedChunkCount ===
                        expectedChunkCount
                    ) {
                        var completeBytes =
                            mergeByteChunks(
                                receivedChunks
                            );

                        receivedChunks = [];
                        receivedChunkCount = 0;
                        expectedChunkCount = 0;

                        openPdf(
                            completeBytes
                        );
                    }
                } catch (error) {
                    console.error(
                        'PDF chunk error:',
                        error
                    );

                    showError(
                        error && error.message
                            ? error.message
                            : 'انتقال اطلاعات PDF ناموفق بود.'
                    );
                }
            };

            function changeZoom(changeAmount) {
                if (!pdfDocument) {
                    return;
                }

                var nextZoom =
                    Math.max(
                        0.5,
                        Math.min(
                            currentZoom +
                            changeAmount,
                            2.5
                        )
                    );

                if (
                    nextZoom ===
                    currentZoom
                ) {
                    return;
                }

                currentZoom =
                    nextZoom;

                zoomValueElement.textContent =
                    Math.round(
                        currentZoom * 100
                    ) + '%';

                renderAllPages();
            }

            zoomInButton.addEventListener(
                'click',
                function () {
                    changeZoom(0.25);
                }
            );

            zoomOutButton.addEventListener(
                'click',
                function () {
                    changeZoom(-0.25);
                }
            );

            window.addEventListener(
                'resize',
                function () {
                    clearTimeout(
                        resizeTimer
                    );

                    resizeTimer =
                        setTimeout(
                            function () {
                                if (
                                    pdfDocument
                                ) {
                                    renderAllPages();
                                }
                            },
                            300
                        );
                }
            );

            if (!window.pdfjsLib) {
                showError(
                    'کتابخانه PDF.js بارگذاری نشد.'
                );

                return;
            }

            window.pdfjsLib
                .GlobalWorkerOptions
                .workerSrc =
                    '${PDF_WORKER_URL}';

            sendToNative('READY');
        })();
    </script>
</body>
</html>
`;

const createPdfUrl = filePath => {
    if (!filePath) {
        return null;
    }

    const normalizedPath =
        String(filePath).trim();

    if (!normalizedPath) {
        return null;
    }

    if (
        /^https?:\/\//i.test(
            normalizedPath
        )
    ) {
        return encodeURI(
            normalizedPath
        );
    }

    const normalizedBaseUrl =
        String(dlUrl || '')
            .trim()
            .replace(/\/+$/, '');

    const normalizedRelativePath =
        normalizedPath.replace(
            /^\/+/,
            ''
        );

    if (
        !normalizedBaseUrl ||
        !normalizedRelativePath
    ) {
        return null;
    }

    return encodeURI(
        `${normalizedBaseUrl}/${normalizedRelativePath}`
    );
};

const SamplePDFReader = ({ route, navigation }) => {
    const webViewRef =
        useRef(null);

    const isMountedRef =
        useRef(true);

    const activeSessionRef =
        useRef(0);

    const viewerReadyRef =
        useRef(false);

    const fileReadyRef =
        useRef(false);

    const cachedFileUriRef =
        useRef(null);

    const fileSizeRef =
        useRef(0);

    const totalChunksRef =
        useRef(0);

    const nextChunkIndexRef =
        useRef(0);

    const awaitingChunkAckRef =
        useRef(false);

    const ackTimerRef =
        useRef(null);

    const [loading, setLoading] =
        useState(true);

    const [error, setError] =
        useState('');

    const [reloadToken, setReloadToken] =
        useState(0);

    // Online ad grants use authenticated, short-lived stream access.
    const secureHeaders = route?.params?.secureHeaders || {};
    const onlineExpiresAt = route?.params?.onlineExpiresAt;

    const sampleFile =
        route?.params
            ?.sample_files?.[0];

    const { i18n } =
        useTranslation();

    const lang =
        i18n.resolvedLanguage ||
        i18n.language ||
        'en';

    const NewStyles = useNewStyles(lang);
    const { colors } = useAppTheme();
    const themedStyles = useMemo(() => getSampleReaderStyles(colors), [colors]);
    // Update only the blank workspace around PDF pages, never page canvases.
    // injectJavaScript avoids recreating the WebView and losing its state.
    const syncReaderChromeTheme = useCallback(() => {
        webViewRef.current?.injectJavaScript(`
            document.documentElement.style.backgroundColor = ${JSON.stringify(colors.background === '#121212' ? '#121212' : '#e9e9e9')};
            if (document.body) document.body.style.backgroundColor = ${JSON.stringify(colors.background === '#121212' ? '#121212' : '#e9e9e9')};
            var status = document.getElementById('status-container');
            if (status) {
                status.style.backgroundColor = ${JSON.stringify(colors.background === '#121212' ? '#121212' : '#e9e9e9')};
                status.style.color = ${JSON.stringify(colors.background === '#121212' ? '#F5F5F5' : '#444444')};
            }
            true;
        `);
    }, [colors]);
    useEffect(() => { syncReaderChromeTheme(); }, [syncReaderChromeTheme]);

    const pdfUrl =
        useMemo(
            () =>
                createPdfUrl(
                    sampleFile?.file_path
                ),
            [sampleFile?.file_path]
        );

    useEffect(() => {
        if (!onlineExpiresAt) return;
        const checkExpiry = () => {
            const deadline = new Date(onlineExpiresAt).getTime();
            if (!Number.isFinite(deadline) || Date.now() >= deadline) navigation.goBack();
        };
        const timer = setInterval(checkExpiry, 5000);
        checkExpiry();
        return () => clearInterval(timer);
    }, [onlineExpiresAt, navigation]);

    const clearAckTimer =
        useCallback(() => {
            if (
                ackTimerRef.current
            ) {
                clearTimeout(
                    ackTimerRef.current
                );

                ackTimerRef.current =
                    null;
            }
        }, []);

    const removeCachedFile =
        useCallback(
            async uri => {
                const targetUri =
                    uri ||
                    cachedFileUriRef.current;

                if (!targetUri) {
                    return;
                }

                if (
                    cachedFileUriRef.current ===
                    targetUri
                ) {
                    cachedFileUriRef.current =
                        null;
                }

                try {
                    await FileSystem.deleteAsync(
                        targetUri,
                        {
                            idempotent: true,
                        }
                    );
                } catch (
                    deleteError
                ) {
                    console.warn(
                        'PDF cache cleanup error:',
                        deleteError
                    );
                }
            },
            []
        );

    const resetTransfer =
        useCallback(() => {
            clearAckTimer();

            viewerReadyRef.current =
                false;

            fileReadyRef.current =
                false;

            fileSizeRef.current =
                0;

            totalChunksRef.current =
                0;

            nextChunkIndexRef.current =
                0;

            awaitingChunkAckRef.current =
                false;
        }, [clearAckTimer]);

    const handleTransferError =
        useCallback(
            async message => {
                clearAckTimer();

                awaitingChunkAckRef.current =
                    false;

                if (
                    isMountedRef.current
                ) {
                    setError(
                        message ||
                        'انتقال PDF ناموفق بود.'
                    );

                    setLoading(false);
                }

                await removeCachedFile();
            },
            [
                clearAckTimer,
                removeCachedFile,
            ]
        );

    const sendNextChunk =
        useCallback(
            async () => {
                const currentSession =
                    activeSessionRef.current;

                if (
                    !viewerReadyRef.current ||
                    !fileReadyRef.current ||
                    awaitingChunkAckRef.current
                ) {
                    return;
                }

                const webView =
                    webViewRef.current;

                const fileUri =
                    cachedFileUriRef.current;

                const fileSize =
                    fileSizeRef.current;

                const totalChunks =
                    totalChunksRef.current;

                const chunkIndex =
                    nextChunkIndexRef.current;

                if (
                    !webView ||
                    !fileUri ||
                    fileSize <= 0 ||
                    totalChunks <= 0
                ) {
                    return;
                }

                if (
                    chunkIndex >=
                    totalChunks
                ) {
                    return;
                }

                awaitingChunkAckRef.current =
                    true;

                try {
                    const position =
                        chunkIndex *
                        PDF_CHUNK_SIZE;

                    const length =
                        Math.min(
                            PDF_CHUNK_SIZE,
                            fileSize - position
                        );

                    if (length <= 0) {
                        throw new Error(
                            'اندازه بخش PDF نامعتبر است.'
                        );
                    }

                    const base64Chunk =
                        await FileSystem
                            .readAsStringAsync(
                                fileUri,
                                {
                                    encoding:
                                        FileSystem
                                            .EncodingType
                                            .Base64,

                                    position,
                                    length,
                                }
                            );

                    if (
                        !isMountedRef.current ||
                        currentSession !==
                            activeSessionRef.current
                    ) {
                        awaitingChunkAckRef.current =
                            false;

                        return;
                    }

                    if (!base64Chunk) {
                        throw new Error(
                            'خواندن فایل PDF ناموفق بود.'
                        );
                    }

                    const currentWebView =
                        webViewRef.current;

                    if (!currentWebView) {
                        throw new Error(
                            'WebView در دسترس نیست.'
                        );
                    }

                    const injectedScript = `
                        if (
                            typeof window.receivePdfChunk ===
                            'function'
                        ) {
                            window.receivePdfChunk(
                                ${JSON.stringify(base64Chunk)},
                                ${chunkIndex},
                                ${totalChunks}
                            );
                        }

                        true;
                    `;

                    currentWebView.injectJavaScript(
                        injectedScript
                    );

                    clearAckTimer();

                    ackTimerRef.current =
                        setTimeout(() => {
                            if (
                                !isMountedRef.current ||
                                currentSession !==
                                    activeSessionRef.current ||
                                !awaitingChunkAckRef.current
                            ) {
                                return;
                            }

                            handleTransferError(
                                'پاسخی از نمایشگر PDF دریافت نشد.'
                            );
                        }, 12000);
                } catch (
                    chunkError
                ) {
                    console.error(
                        'PDF chunk send error:',
                        chunkError
                    );

                    await handleTransferError(
                        chunkError?.message ||
                        'ارسال PDF به WebView ناموفق بود.'
                    );
                }
            },
            [
                clearAckTimer,
                handleTransferError,
            ]
        );

    useEffect(() => {
        CaptureProtection.prevent();

        return () => {
            CaptureProtection.allow();
        };
    }, []);

    useEffect(() => {
        isMountedRef.current =
            true;

        return () => {
            isMountedRef.current =
                false;

            activeSessionRef.current +=
                1;

            clearAckTimer();

            removeCachedFile();
        };
    }, [
        clearAckTimer,
        removeCachedFile,
    ]);

    useEffect(() => {
        let cancelled =
            false;

        const sessionId =
            activeSessionRef.current +
            1;

        activeSessionRef.current =
            sessionId;

        resetTransfer();

        setLoading(true);
        setError('');

        const preparePdf =
            async () => {
                await removeCachedFile();

                if (
                    cancelled ||
                    !isMountedRef.current ||
                    sessionId !==
                        activeSessionRef.current
                ) {
                    return;
                }

                if (!pdfUrl) {
                    setError(
                        'آدرس فایل PDF معتبر نیست.'
                    );

                    setLoading(false);
                    return;
                }

                if (
                    !FileSystem.cacheDirectory
                ) {
                    setError(
                        'حافظه موقت برنامه در دسترس نیست.'
                    );

                    setLoading(false);
                    return;
                }

                const randomPart =
                    Math.random()
                        .toString(36)
                        .slice(2);

                const targetUri =
                    FileSystem.cacheDirectory +
                    `sample-pdf-${Date.now()}-${randomPart}.pdf`;

                cachedFileUriRef.current =
                    targetUri;

                try {
                    const downloadResult =
                        await FileSystem.downloadAsync(
                            pdfUrl,
                            targetUri,
                            {
                                headers: {
                                    Accept:
                                        'application/pdf',
                                },
                            }
                        );

                    if (
                        cancelled ||
                        !isMountedRef.current ||
                        sessionId !==
                            activeSessionRef.current
                    ) {
                        await removeCachedFile(
                            downloadResult.uri ||
                            targetUri
                        );

                        return;
                    }

                    if (
                        downloadResult.status <
                            200 ||
                        downloadResult.status >=
                            300
                    ) {
                        throw new Error(
                            `دانلود PDF ناموفق بود. کد پاسخ: ${downloadResult.status}`
                        );
                    }

                    const fileInfo =
                        await FileSystem.getInfoAsync(
                            downloadResult.uri,
                            {
                                size: true,
                            }
                        );

                    if (
                        cancelled ||
                        !isMountedRef.current ||
                        sessionId !==
                            activeSessionRef.current
                    ) {
                        await removeCachedFile(
                            downloadResult.uri
                        );

                        return;
                    }

                    if (
                        !fileInfo.exists ||
                        fileInfo.isDirectory
                    ) {
                        throw new Error(
                            'فایل دانلودشده معتبر نیست.'
                        );
                    }

                    if (
                        !fileInfo.size ||
                        fileInfo.size <= 0
                    ) {
                        throw new Error(
                            'فایل PDF خالی است.'
                        );
                    }

                    cachedFileUriRef.current =
                        downloadResult.uri;

                    fileSizeRef.current =
                        fileInfo.size;

                    totalChunksRef.current =
                        Math.ceil(
                            fileInfo.size /
                            PDF_CHUNK_SIZE
                        );

                    nextChunkIndexRef.current =
                        0;

                    fileReadyRef.current =
                        true;

                    sendNextChunk();
                } catch (
                    downloadError
                ) {
                    console.error(
                        'PDF download error:',
                        downloadError
                    );

                    await removeCachedFile(
                        targetUri
                    );

                    if (
                        cancelled ||
                        !isMountedRef.current ||
                        sessionId !==
                            activeSessionRef.current
                    ) {
                        return;
                    }

                    setError(
                        downloadError?.message ||
                        'دریافت فایل PDF ناموفق بود.'
                    );

                    setLoading(false);
                }
            };

        preparePdf();

        return () => {
            cancelled =
                true;

            clearAckTimer();
        };
    }, [
        pdfUrl,
        reloadToken,
        clearAckTimer,
        removeCachedFile,
        resetTransfer,
        sendNextChunk,
    ]);

    const handleWebViewMessage =
        useCallback(
            event => {
                const rawMessage =
                    event?.nativeEvent?.data;

                if (!rawMessage) {
                    return;
                }

                let message;

                try {
                    message =
                        JSON.parse(
                            rawMessage
                        );
                } catch (
                    parseError
                ) {
                    console.warn(
                        'Invalid PDF WebView message:',
                        rawMessage
                    );

                    return;
                }

                switch (
                    message?.type
                ) {
                    case 'READY':
                        viewerReadyRef.current =
                            true;

                        sendNextChunk();
                        break;

                    case 'CHUNK_RECEIVED': {
                        const receivedIndex =
                            Number(
                                message
                                    ?.payload
                                    ?.index
                            );

                        if (
                            !Number.isInteger(
                                receivedIndex
                            )
                        ) {
                            return;
                        }

                        if (
                            receivedIndex !==
                            nextChunkIndexRef.current
                        ) {
                            return;
                        }

                        clearAckTimer();

                        awaitingChunkAckRef.current =
                            false;

                        nextChunkIndexRef.current +=
                            1;

                        sendNextChunk();
                        break;
                    }

                    case 'RENDERED':
                        clearAckTimer();

                        awaitingChunkAckRef.current =
                            false;

                        setLoading(false);
                        setError('');

                        removeCachedFile();
                        break;

                    case 'SCRIPT_WARNING':
                        console.warn(
                            'PDF.js cross-origin script warning:',
                            message?.payload
                        );
                        break;

                    case 'ERROR':
                        console.error(
                            'PDF.js viewer error:',
                            message?.payload
                        );

                        clearAckTimer();

                        awaitingChunkAckRef.current =
                            false;

                        setError(
                            message
                                ?.payload
                                ?.message ||
                            'نمایش فایل PDF ناموفق بود.'
                        );

                        setLoading(false);

                        removeCachedFile();
                        break;

                    default:
                        break;
                }
            },
            [
                clearAckTimer,
                removeCachedFile,
                sendNextChunk,
            ]
        );

    const handleWebViewError =
        useCallback(
            event => {
                console.error(
                    'PDF WebView error:',
                    event?.nativeEvent
                );

                clearAckTimer();

                setError(
                    event
                        ?.nativeEvent
                        ?.description ||
                    'اجرای WebView ناموفق بود.'
                );

                setLoading(false);

                removeCachedFile();
            },
            [
                clearAckTimer,
                removeCachedFile,
            ]
        );

    const handleRetry =
        useCallback(() => {
            setReloadToken(
                currentValue =>
                    currentValue + 1
            );
        }, []);

    return (
        <SafeAreaView
            style={NewStyles.container}
            edges={['bottom']}
        >
            <View style={themedStyles.container}>
                <WebView
                    key={`${pdfUrl || 'empty'}-${reloadToken}`}
                    ref={webViewRef}
                    source={{
                        html: PDF_VIEWER_HTML,
                    }}
                    originWhitelist={['*']}
                    style={themedStyles.webView}
                    javaScriptEnabled
                    domStorageEnabled
                    cacheEnabled
                    setSupportMultipleWindows={false}
                    mixedContentMode="never"
                    androidLayerType="hardware"
                    overScrollMode="never"
                    allowsInlineMediaPlayback
                    showsVerticalScrollIndicator={false}
                    showsHorizontalScrollIndicator={false}
                    onMessage={handleWebViewMessage}
                    onLoadEnd={syncReaderChromeTheme}
                    onError={handleWebViewError}
                    onContentProcessDidTerminate={
                        handleRetry
                    }
                />

                {loading && !error ? (
                    <View
                        style={
                            themedStyles.loadingOverlay
                        }
                    >
                        <ActivityIndicator
                            size="large"
                            color="#27187e"
                        />

                        <Text
                            style={
                                themedStyles.loadingText
                            }
                        >
                            در حال آماده‌سازی فایل PDF...
                        </Text>
                    </View>
                ) : null}

                {error ? (
                    <View
                        style={
                            themedStyles.errorOverlay
                        }
                    >
                        <Text
                            style={
                                themedStyles.errorTitle
                            }
                        >
                            نمایش فایل ناموفق بود
                        </Text>

                        <Text
                            style={
                                themedStyles.errorText
                            }
                        >
                            {error}
                        </Text>

                        <Pressable
                            style={
                                themedStyles.retryButton
                            }
                            onPress={
                                handleRetry
                            }
                        >
                            <Text
                                style={
                                    themedStyles.retryButtonText
                                }
                            >
                                تلاش مجدد
                            </Text>
                        </Pressable>
                    </View>
                ) : null}
            </View>
        </SafeAreaView>
    );
};

export default SamplePDFReader;

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#e9e9e9',
    },

    webView: {
        flex: 1,
        backgroundColor: '#e9e9e9',
    },

    loadingOverlay: {
        ...StyleSheet.absoluteFill,

        zIndex: 20,

        alignItems: 'center',
        justifyContent: 'center',

        backgroundColor: '#ffffff',
    },

    loadingText: {
        marginTop: 12,

        color: '#444444',

        fontSize: 14,
        textAlign: 'center',
    },

    errorOverlay: {
        ...StyleSheet.absoluteFill,

        zIndex: 30,

        alignItems: 'center',
        justifyContent: 'center',

        paddingHorizontal: 24,

        backgroundColor: '#ffffff',
    },

    errorTitle: {
        marginBottom: 10,

        color: '#b42318',

        fontSize: 17,
        fontWeight: '700',
        textAlign: 'center',
    },

    errorText: {
        color: '#555555',

        fontSize: 14,
        lineHeight: 24,
        textAlign: 'center',
    },

    retryButton: {
        minWidth: 130,

        marginTop: 20,
        paddingHorizontal: 20,
        paddingVertical: 12,

        alignItems: 'center',
        justifyContent: 'center',

        backgroundColor: '#27187e',
        borderRadius: 10,
    },

    retryButtonText: {
        color: '#ffffff',

        fontSize: 14,
        fontWeight: '700',
    },
});
// Original PDF pages and annotation canvas keep their authored colors.
// The host screen, loading and error overlays alone respond to Dark mode.
const getSampleReaderStyles = (colors) => colors.background === '#121212'
    ? StyleSheet.create({
        ...styles,
        container: { ...styles.container, backgroundColor: colors.background },
        webView: { ...styles.webView, backgroundColor: colors.background },
        loadingOverlay: { ...styles.loadingOverlay, backgroundColor: colors.background },
        errorOverlay: { ...styles.errorOverlay, backgroundColor: colors.background },
        loadingText: { ...styles.loadingText, color: colors.textSecondary },
        errorText: { ...styles.errorText, color: colors.textSecondary },
    })
    : styles;
