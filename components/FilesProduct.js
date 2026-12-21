import { Image, Pressable, StyleSheet, Text, View } from 'react-native'
import React, { useMemo } from 'react'
import { ImageBackground } from 'expo-image';
import { dlUrl } from '../services/URL';
import { useNewStyles, deviceWidth, deviceWidthScreen, langIsRTL } from '../styles/NewStyles';
import { Dimensions } from 'react-native';
import { themeColor0, themeColor12, themeColor4 } from '../theme/Color';
import StarIcon from '../assets/svg/StarIcon';
import { useTranslation } from 'react-i18next';
import { formatPrice } from '../helpers/Common';
import { useNavigation } from '@react-navigation/native';
import { FontAwesome6, Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '../context/ThemeProvider';

const FilesProduct = ({ item, type, explore }) => {

    const navigation = useNavigation()
    const { t } = useTranslation()
    const { i18n } = useTranslation();
    const lang = i18n.resolvedLanguage ?? i18n.language ?? 'en';

    const NewStyles = useNewStyles(lang);
    const { colors } = useAppTheme();


    const cardConfig = useMemo(() => {
        if (type == 'horizontal') {
            return {
                width: deviceWidth >= 768 ? 232.5 : 155,
                height: deviceWidth >= 768 ? 317.25 : 211.5,
            }
        } else {
            return {
                width: deviceWidth * 0.45,

                backgroundColor: colors.surface
            }
        }
        return null;
    }, [type, colors]);
    if (type == 'horizontal') {

        return (
            <Pressable style={[cardConfig, NewStyles.border8, NewStyles.shadow, { marginVertical: 20 }]} onPress={() => { navigation.navigate('FileDetail', { id: item?.id }) }}>
                {type == 'horizontal' && <ImageBackground source={{ uri: `${dlUrl}/${item?.image_gallery?.image_path}` }} style={{ height: '100%', width: '100%' }} imageStyle={[NewStyles.border8]}>
                    <View style={[{ position: 'absolute', zIndex: 1, alignSelf: 'flex-end', gap: 5 }, NewStyles.row]}>
                        {((item?.discounted_price > 0 && item?.discounted_price != null)) &&
                            <View style={{ height: 35, width: 35, backgroundColor: 'red', borderTopRightRadius: 8, borderBottomLeftRadius: 40, borderBottomRightRadius: 40, alignItems: 'center', paddingTop: 5 }}>
                                <Text style={{ color: '#fff', fontFamily: langIsRTL(lang) ? 'VazirBold' : 'VazirThin', fontSize: 12 }}>{parseInt((1 - item?.discounted_price / item.price) * 100)}% </Text>
                            </View>
                        }
                        {item?.need_subscription == 1 &&
                            <View style={[{ height: 35, width: 35, backgroundColor: themeColor0.bgColor(1), alignItems: 'center', }, NewStyles.border100, NewStyles.center]}>
                                <FontAwesome6 name={"crown"} size={15} color={themeColor4.bgColor(1)} />
                            </View>
                        }
                    </View>
                </ImageBackground>}

            </Pressable>
        )
    } else if (item?.is_album == 0 || explore) {

        return (
            <Pressable style={[cardConfig, NewStyles.border8, NewStyles.shadow, { marginVertical: 20 }]} onPress={() => {
                if (item?.is_album == 1) {
                    navigation.navigate('AlbumDetail', { id: item?.id })
                } else {
                    navigation.navigate('FileDetail', { id: item?.id })
                }
            }}>
                <View style={[{ position: 'absolute', zIndex: 1, alignSelf: 'flex-end', gap: 5 }, NewStyles.row]}>
                    {((item?.discounted_price && item?.discounted_price != null)) &&
                        <View style={{ height: 35, width: 35, backgroundColor: 'red', borderTopRightRadius: 8, borderBottomLeftRadius: 40, borderBottomRightRadius: 40, alignItems: 'center', paddingTop: 5 }}>
                            <Text style={{ color: '#fff', fontFamily: langIsRTL(lang) ? 'VazirBold' : 'VazirThin', fontSize: 12 }}>{parseInt((1 - item?.discounted_price / item.price) * 100)}% </Text>
                        </View>
                    }
                    {item?.need_subscription == 1 &&
                        <View style={[{ height: 35, width: 35, backgroundColor: themeColor0.bgColor(1), alignItems: 'center', }, NewStyles.border100, NewStyles.center]}>
                            <FontAwesome6 name={"crown"} size={15} color={themeColor4.bgColor(1)} />
                        </View>
                    }
                </View>
                <Image source={{ uri: `${dlUrl}/${item?.image_gallery?.image_path}` }} style={[{ aspectRatio: 1, width: '100%' }, NewStyles.border8]} />
                <View style={{ alignItems: 'flex-end', justifyContent: 'flex-end', width: '100%', padding: 10, gap: 5, }}>
                    <Text style={[NewStyles.text10]} numberOfLines={2}>
                        {item.title}
                    </Text>
                    <Text style={[NewStyles.text1, { fontSize: 12 }]} numberOfLines={2}>
                        {item?.is_album == 1 ? item?.album_category?.title : item?.category?.title}
                    </Text>
                    <View style={[NewStyles.row, { gap: 5 }]}>
                        <Text style={NewStyles.text10}>{item.file_comment_avg_rate ? (parseFloat(item.file_comment_avg_rate).toFixed(1)) : 0}</Text>
                        <StarIcon color={themeColor12.bgColor(1)} />
                    </View>
                    <View style={{ width: '100%', gap: 3 }}>
                        {item?.discounted_price ? (
                            <Text style={[NewStyles.discountText, NewStyles.text1, { fontSize: 11, width: '100%', textAlign: langIsRTL(lang) ? 'right' : 'left' }]}>
                                {formatPrice(item?.price)} {t('currency unit')}
                            </Text>
                        ) : null}
                        {item?.need_subscription != 1 && <Text style={[NewStyles.text10, { width: '100%', textAlign: langIsRTL(lang) ? 'right' : 'left' }]}>
                            {item?.price == 0 ? t('Free') : formatPrice(item?.discounted_price ?? item?.price) + ' ' + t('currency unit')}
                        </Text>}
                        {Number(item?.usdt_price) > 0 && (
                            <Text style={[NewStyles.text3, { width: '100%', textAlign: langIsRTL(lang) ? 'right' : 'left', writingDirection: 'ltr' }]}>
                                {Number(item.usdt_price).toFixed(2)} USDT
                            </Text>
                        )}
                    </View>
                </View>

            </Pressable>

        )
    } else if (item?.is_album == 1) {
        return (
            <Pressable style={[cardConfig, NewStyles.border8, item?.is_album == 0 && NewStyles.shadow, { marginVertical: 20 }]} onPress={() => {
                navigation.navigate('AlbumDetail', { id: item?.id })
            }}>
                {((item?.discounted_price && item?.discounted_price != null)) &&
                    <View style={{ position: 'absolute', zIndex: 1, alignSelf: 'flex-end', height: 35, width: 35, backgroundColor: 'red', borderTopRightRadius: 8, borderBottomLeftRadius: 40, borderBottomRightRadius: 40, alignItems: 'center', paddingTop: 5 }}>
                        <Text style={{ color: '#fff', fontFamily: langIsRTL(lang) ? 'VazirBold' : 'VazirThin', fontSize: 12 }}>{parseInt((1 - item?.discounted_price / item.price) * 100)}% </Text>
                    </View>
                }
                <Image source={{ uri: `${dlUrl}/${item?.image_gallery?.image_path}` }} style={[{ aspectRatio: 1, width: '100%' }, NewStyles.border8]} />
                <View style={{ alignItems: 'flex-end', justifyContent: 'flex-end', width: '100%', padding: 10, gap: 2, }}>
                    <Text style={[NewStyles.text10]} numberOfLines={2}>
                        {item.title}
                    </Text>
                    <View style={[NewStyles.rowWrapper, { width: '100%' }]}>
                        <Text style={[NewStyles.text1, { fontSize: 12, flex: 1 }]} numberOfLines={2}>
                            {item?.album_category?.title}
                        </Text>
                        <View style={[NewStyles.row, { gap: 5 }]}>
                            <Text style={NewStyles.text10}>{item.file_comment_avg_rate ? (parseFloat(item.file_comment_avg_rate).toFixed(1)) : 0}</Text>
                            <StarIcon color={themeColor12.bgColor(1)} />
                        </View>
                    </View>
                    <View style={{ width: '100%', gap: 3 }}>
                        {item?.discounted_price ? (
                            <Text style={[NewStyles.discountText, NewStyles.text1, { fontSize: 11, width: '100%', textAlign: langIsRTL(lang) ? 'right' : 'left' }]}>
                                {formatPrice(item?.price)} {t('currency unit')}
                            </Text>
                        ) : null}
                        <Text style={[NewStyles.text10, { width: '100%', textAlign: langIsRTL(lang) ? 'right' : 'left' }]}>
                            {item?.price == 0 ? t('Free') : formatPrice(item?.discounted_price ?? item?.price) + ' ' + t('currency unit')}
                        </Text>
                        {Number(item?.usdt_price) > 0 && (
                            <Text style={[NewStyles.text3, { width: '100%', textAlign: langIsRTL(lang) ? 'right' : 'left', writingDirection: 'ltr' }]}>
                                {Number(item.usdt_price).toFixed(2)} USDT
                            </Text>
                        )}
                    </View>
                </View>

            </Pressable>
        )
    }
}

export default FilesProduct

const styles = StyleSheet.create({})