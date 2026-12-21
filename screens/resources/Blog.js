import { Image, Linking, StyleSheet, Text, View } from 'react-native'
import React, { useEffect, useState } from 'react'
import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import { WebView } from 'react-native-webview';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNewStyles } from '../../styles/NewStyles';
import { useAppTheme } from '../../context/ThemeProvider';
import { imageUri, mainUri } from '../../services/URL';
import Button from '../../components/Button';
import { useTranslation } from 'react-i18next';

let articleFonts;

function loadFontData(fontModule) {
    return Asset.fromModule(fontModule)
        .downloadAsync()
        .then(({ localUri }) => new File(localUri).base64());
}

function loadArticleFonts() {
    if (!articleFonts) {
        articleFonts = Promise.all([
            loadFontData(require('../../assets/fonts/VazirThin.ttf')),
            loadFontData(require('../../assets/fonts/Vazirmatn-Bold.ttf')),
        ])
            .catch((error) => {
                articleFonts = undefined;
                console.warn('Could not load the blog fonts', error);
                return false;
            });
    }

    return articleFonts;
}

const Blog = ({ route }) => {
    const params = route?.params;
    const data = params?.data
    const { i18n } = useTranslation();
    const lang = i18n.resolvedLanguage ?? i18n.language ?? 'en';
    const NewStyles = useNewStyles(lang);
    const { colors, isDark } = useAppTheme();
    const [fontData, setFontData] = useState(null);

    useEffect(() => {
        let mounted = true;
        loadArticleFonts().then((fonts) => {
            if (mounted) setFontData(fonts);
        });
        return () => { mounted = false; };
    }, []);

    const htmlContent = `
        <html dir="rtl">
            <head>
                <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" />
                <style>
                    ${fontData ? `
                        @font-face {
                            font-family: "Article Vazir";
                            src: url("data:font/ttf;base64,${fontData[0]}") format("truetype");
                            font-weight: 400;
                        }
                        @font-face {
                            font-family: "Article Vazir";
                            src: url("data:font/ttf;base64,${fontData[1]}") format("truetype");
                            font-weight: 700;
                        }
                        body,
                        body :not(pre, code, kbd, samp, pre *, code *, kbd *, samp *, svg, svg *) {
                            font-family: "Article Vazir", sans-serif !important;
                        }
                    ` : ''}
                    body {
                        font-size: 16px;
                        line-height: 1.6;
                        padding: 10px;
                        color: #333;
                        ${isDark ? `color: ${colors.text}; background-color: ${colors.background};` : ''}
                        margin: 0;
                        overflow-x: hidden; /* جلوگیری از اسکرول افقی */
                        word-wrap: break-word; /* شکستن متن‌های طولانی */
                        
                    }
                    * {
                        max-width: 100% !important; /* هیچ عنصری بیشتر از عرض صفحه نشه */
                        box-sizing: border-box;
                    }
                    img, video, iframe {
                        max-width: 100% !important;
                        height: auto !important;
                    }
                    table {
                        width: 100% !important;
                        border-collapse: collapse;
                    }
                </style>
            </head>
            <body>
            <img src="${imageUri}/${data?.image_path}" >
                ${data?.short_description}
                ${data?.long_description}
            </body>
        </html>
    `;
    return (
        <SafeAreaView edges={{ top: 'off', bottom: 'additive' }} style={NewStyles.container}>
            {/* <Image source={{uri:`${imageUri}/${data?.image_path}`}} style={{width:'100%', aspectRatio:1.5, resizeMode:'contain'}} /> */}
            {fontData !== null && <WebView
                style={[styles.container, isDark && { backgroundColor: colors.background }]}
                originWhitelist={['*']}
                scrollEnabled={false}
                source={{ html: htmlContent }}
                scalesPageToFit={false}  // مقیاس‌بندی اتوماتیک رو غیرفعال می‌کنه
            />}
            <View style={{ paddingHorizontal: '5%' }}>
                <Button title={'مشاهده کامل در وبسایت'} onPress={() => {
                    Linking.openURL(`${mainUri}/blog/${data?.id}`)
                }} />
            </View>
        </SafeAreaView>
    )
}

export default Blog

const styles = StyleSheet.create({
    container: {
        // flex: 1,
    },
})
