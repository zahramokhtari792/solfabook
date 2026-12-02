import { ActivityIndicator, FlatList, Image, RefreshControl, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import React, { use, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next';
import { useNewStyles } from '../../styles/NewStyles';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useDispatch, useSelector } from 'react-redux';
import axios from 'axios';
import { dlUrl, uri } from '../../services/URL';
import { formatPrice, handleError, showToastOrAlert } from '../../helpers/Common';
import BlankScreen from '../../components/BlankScreen';
import { Ionicons } from '@expo/vector-icons';
import { themeColor1, themeColor4, themeColor6 } from '../../theme/Color';
import Loader from '../../components/Loader';
import Button from '../../components/Button';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { fetchUser } from '../../slices/userSlice';
import PaymentModal from '../../components/PaymentModal';
import { useCryptoCheckout } from '../../hooks/useCryptoCheckout';
import { getCryptoSettings } from '../../services/cryptoPayments';
import { queryClient } from '../../lib/queryClient';
import * as Linking from "expo-linking";

const AlbumCart = () => {
    const navigation = useNavigation()
    const { i18n } = useTranslation();
    const { t } = useTranslation();
    const lang = i18n.resolvedLanguage ?? i18n.language ?? 'en';
    const NewStyles = useNewStyles(lang);
    const [data, setData] = useState([])
    const [loader, setLoader] = useState(true)
    const [paymentLoader, setPaymentLoader] = useState(false)
    const [refreshing, setRefreshing] = useState(false)
    const [removeLoader, setRemoveLoader] = useState(false)
    const userToken = useSelector(state => state.auth?.token)
    const user = useSelector(state => state.user?.data)
    const [fileGalleryId, setFileGalleryId] = useState()
    const [cryptoEnabled, setCryptoEnabled] = useState(false)
    const allTracksHaveTomanPrice = data.length > 0 && data.every(item => Number(item?.file_gallery?.discounted_price ?? item?.file_gallery?.price) > 0);
    const allTracksHaveUsdtPrice = data.length > 0 && data.every(item => Number(item?.file_gallery?.usdt_price) > 0);
    const canPayWithToman = allTracksHaveTomanPrice;
    const canPayWithCrypto = cryptoEnabled && allTracksHaveUsdtPrice;
    const hasCommonPaymentMethod = allTracksHaveTomanPrice || allTracksHaveUsdtPrice;
    const refreshPurchasedAlbums = () => {
        queryClient.invalidateQueries({ queryKey: ['my-albums', userToken] });
        queryClient.invalidateQueries({
            predicate: ({ queryKey }) => queryKey[0] === 'music-player-files' &&
                queryKey[3] === userToken && String(queryKey[2]).startsWith('album-tracks'),
        });
    };
    useEffect(() => { getCryptoSettings().then(settings => setCryptoEnabled(Boolean(settings?.enabled))).catch(() => setCryptoEnabled(false)); }, [])
    const { payWithCrypto } = useCryptoCheckout(userToken, () => {
        refreshPurchasedAlbums();
        fetchAlbumCarts();
        dispatch(fetchUser(userToken));
        navigation.navigate('MainLayout', { screen: 'MyLibrary', params: { screen: 'MyAlbum' } });
    });
    const handleRedirect = (event) => {
        const { queryParams } = Linking.parse(event?.url);
        console.log(queryParams);

        if (queryParams?.status == 'OK' && queryParams?.type == 'cart_pay') {
            refreshPurchasedAlbums();
            fetchAlbumCarts()
            showToastOrAlert(t("Payment was successful."))
            navigation.navigate('MainLayout', { screen: 'MyLibrary', params: { screen: 'MyAlbum' } })
        } else if (queryParams?.status == 'NOK' && queryParams?.type == 'cart_pay') {
            showToastOrAlert(t('The payment encountered an error.'))
        }
    }


    const redirectUrl = Linking.createURL("/?");
    const gatewayAlbumCartPayment = async () => {
        try {
            let result = await Linking.openURL(`${uri}/gatewayAlbumCartPayment?linkingUri=${redirectUrl}&user_id=${user?.id}`);
            let redirectData;
            if (result.url) {
                redirectData = Linking.parse(result.url);
            }
        } catch (error) {
            setLoader(false);
        } finally {
            setLoader(false)
        }
    }
    useFocusEffect(
        React.useCallback(() => {
            const subscription = Linking.addEventListener('url', handleRedirect);

            return () => {
                subscription.remove();
            };
        }, [handleRedirect])
    );
    const dispatch = useDispatch()
    const fetchAlbumCarts = () => {
        axios.get(`${uri}/fetchAlbumCarts`, { headers: { 'Accept': 'application/json', 'Authorization': `Bearer ${userToken}` } })
            .then((res) => {
                setData(res?.data);
            })
            .catch((err) => {
                handleError(err)
            })
            .finally(() => {
                setLoader(false)
                setRefreshing(false)
                setRemoveLoader(false)
            })
    }

    const removeFromAlbumCart = (file_gallery_id) => {
        setFileGalleryId(file_gallery_id)
        setRemoveLoader(true)
        axios.post(`${uri}/removeFromAlbumCart`, { file_gallery_id: file_gallery_id }, { headers: { 'Accept': 'application/json', 'Authorization': `Bearer ${userToken}` } })
            .then((res) => {
                fetchAlbumCarts()
            })
            .catch((err) => {
                console.log(err);
                setRemoveLoader(false)
                handleError(err)
            })
            .finally(() => {
                setFileGalleryId()
            })
    }

    const walletPayment = () => {
        setPaymentLoader(true)
        axios.post(`${uri}/walletAlbumCartPayment`, {}, { headers: { 'Accept': 'application/json', 'Authorization': `Bearer ${userToken}` } })
            .then((res) => {
                console.log(res?.data);
                refreshPurchasedAlbums();
                showToastOrAlert(t("Payment was successful."))
                navigation.navigate('MainLayout', { screen: 'MyLibrary', params: { screen: 'MyAlbum' } })
            })
            .catch((err) => {
                handleError(err)
            })
            .finally(() => {
                setPaymentLoader(false)
                dispatch(fetchUser(userToken))
            })
    }
    useEffect(() => {
        fetchAlbumCarts()
    }, [])

    const totalPrice = () => {
        if (!allTracksHaveTomanPrice) return null;
        return data.reduce((sum, item) => sum + Number(item.file_gallery.discounted_price ?? item.file_gallery.price), 0);
    }

    if (loader) {
        return (
            <Loader />
        )
    }
    return (
        <SafeAreaView style={NewStyles.container} edges={{ top: 'off', bottom: 'additive' }}>
            <FlatList
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => {
                    setRefreshing(true)
                    fetchAlbumCarts()
                }} />}
                data={data}
                keyExtractor={(item, index) => index.toString()}
                ListEmptyComponent={() => {
                    return (
                        <BlankScreen />
                    )
                }}
                contentContainerStyle={[{ gap: 10, paddingHorizontal: '5%', paddingVertical: 15 }, data?.length == 0 && { flex: 1 }]}
                renderItem={({ item }) => {
                    return (
                        <View style={{ borderBottomColor: themeColor1.bgColor(0.7), borderBottomWidth: StyleSheet.hairlineWidth, paddingBottom: 15 }}>
                            <View style={NewStyles.rowWrapper}>
                                <View style={[NewStyles.row, { gap: 10, flex: 1 }]}>
                                    <Image source={{ uri: `${dlUrl}/${item?.file_gallery?.file?.image_gallery?.image_path}` }} style={[{ width: 70, height: 70 }, NewStyles.border10]} />
                                    <View style={{ flex: 1 }}>
                                        <Text style={[NewStyles.text10, { width: '90%', }]} >{item?.file_gallery?.title}</Text>
                                        <Text style={[NewStyles.text10, { width: '90%', }]}>{item?.publisher?.name}</Text>
                                        <View style={[NewStyles.row, { gap: 5 }]}>
                                            {Number(item?.file_gallery?.discounted_price ?? item?.file_gallery?.price) > 0 && <Text style={[NewStyles.title10]}>{formatPrice(item.file_gallery.discounted_price ?? item.file_gallery.price)} {t("currency unit")}</Text>}
                                            {Number(item?.file_gallery?.usdt_price) > 0 && <Text style={[NewStyles.text3, { marginTop: 3 }]}>{Number(item.file_gallery.usdt_price).toFixed(2)} USDT</Text>}
                                            {
                                                Number(item?.file_gallery?.discounted_price) > 0 && Number(item?.file_gallery?.price) > Number(item?.file_gallery?.discounted_price) && <Text style={[NewStyles.text3, { textDecorationLine: 'line-through', textDecorationStyle: 'solid' }]}>{formatPrice(item?.file_gallery?.price)} {t("currency unit")}</Text>
                                            }
                                        </View>
                                    </View>
                                </View>
                                <TouchableOpacity disabled={removeLoader} style={[{ padding: 10, backgroundColor: themeColor6.bgColor(0.1) }, NewStyles.border10]} onPress={() => {
                                    removeFromAlbumCart(item?.file_gallery_id)
                                }}>
                                    {removeLoader && fileGalleryId === item?.file_gallery_id ? <ActivityIndicator size="small" color={themeColor6.bgColor(1)} /> : <Ionicons name={'trash'} color={themeColor6.bgColor(1)} size={24} />}
                                </TouchableOpacity>
                            </View>
                        </View>
                    )
                }}
            />
            {data?.length > 0 && <View style={{ width: '100%', backgroundColor: themeColor1.bgColor(0.1), paddingHorizontal: '5%', paddingTop: 20 }}>
                {allTracksHaveTomanPrice && <Text style={NewStyles.title10}>{t("Total price")}: {formatPrice(totalPrice())} {t("currency unit")}</Text>}
                {allTracksHaveUsdtPrice && <Text style={NewStyles.title10}>{t('USDT total')}: {data.reduce((sum, item) => sum + Number(item.file_gallery.usdt_price), 0).toFixed(2)} USDT</Text>}
                {!hasCommonPaymentMethod && <Text style={[NewStyles.text3, { marginTop: 8, marginBottom: 4, textAlign: 'center' }]}>{t('No common payment method for selected tracks.')}</Text>}
                {allTracksHaveUsdtPrice && !allTracksHaveTomanPrice && !cryptoEnabled && <Text style={[NewStyles.text3, { marginTop: 8, marginBottom: 4, textAlign: 'center' }]}>{t('Crypto payment unavailable')}</Text>}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between' }}>
                    {canPayWithToman && <View style={{ flexGrow: 1, flexBasis: 0, minWidth: 96 }}>
                        <Button title={t('Wallet payment')} customStyle={{ marginVertical: 8, paddingHorizontal: 4 }} textStyle={{ fontSize: 11, lineHeight: 15, textAlign: 'center', flexShrink: 1 }} onPress={walletPayment} loading={paymentLoader} />
                    </View>}
                    {canPayWithToman && <View style={{ flexGrow: 1, flexBasis: 0, minWidth: 96 }}>
                        <Button title={t('Gateway payment')} customStyle={{ marginVertical: 8, paddingHorizontal: 4 }} textStyle={{ fontSize: 11, lineHeight: 15, textAlign: 'center', flexShrink: 1 }} onPress={gatewayAlbumCartPayment} />
                    </View>}
                    {canPayWithCrypto && <View style={{ flexGrow: 1, flexBasis: 0, minWidth: 96 }}>
                        <Button title={t('Pay directly with crypto')} customStyle={{ marginVertical: 8, paddingHorizontal: 4 }} textStyle={{ fontSize: 11, lineHeight: 15, textAlign: 'center', flexShrink: 1 }} onPress={() => payWithCrypto({ album_cart: true })} />
                    </View>}
                </View>
            </View>}
        </SafeAreaView>
    )
}

export default AlbumCart

const styles = StyleSheet.create({})