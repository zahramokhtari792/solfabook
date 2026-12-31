import { useAppTheme } from '../../context/ThemeProvider';
import { Alert, AppState, FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View, Image, KeyboardAvoidingView, Platform, ImageBackground, RefreshControl, ActivityIndicator } from 'react-native'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNewStyles, deviceWidthScreen, langIsRTL } from '../../styles/NewStyles';
import axios from 'axios';
import { dlUrl, imageUri, mainUri, uri } from '../../services/URL';
import { formatBytes, formatPrice, handleError, showToastOrAlert } from '../../helpers/Common';
import Loader from '../../components/Loader';
import RichDescription from '../../components/RichDescription';
import { useFocusEffect } from '@react-navigation/native';
import { themeColor0, themeColor1, themeColor10, themeColor11, themeColor12, themeColor3, themeColor4, themeColor6, themeColor7 } from '../../theme/Color';
import ShareIcon from './../../assets/svg/ShareIcon';
import HeartIconFill from './../../assets/svg/HeartIconFill';
import HeartIcon from './../../assets/svg/HeartIcon';
import BookmarkFillIcon from './../../assets/svg/BookmarkFillIcon';
import BookmarkIcon from './../../assets/svg/BookmarkIcon';
import { useDispatch, useSelector } from 'react-redux';
import { useLoginModal } from '../../context/LoginProvider';
import { useTranslation } from 'react-i18next';
import Button from '../../components/Button';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import StarIcon from '../../assets/svg/StarIcon';
import EmptyStarIcon from '../../assets/svg/EmptyStarIcon';
import * as Linking from "expo-linking";
import ConfirmationModal from './../../components/ConfirmationModal';
import Avatar from '../../components/Avatar';
import PaymentModal from '../../components/PaymentModal';
import UsdtPurchaseButton from '../../components/UsdtPurchaseButton';
import AlertModal from '../../components/AlertModal';
import { LinearGradient } from 'expo-linear-gradient';
import AudioPlayer from '../../components/AudioPlayer';
import { fetchUser } from '../../slices/userSlice';
import { CaptureProtection } from '../../helpers/CaptureProtection';
import { shareContent } from '../../helpers/ShareHelper';
import { queryClient } from '../../lib/queryClient';
import { useCryptoCheckout } from '../../hooks/useCryptoCheckout';
import useTomanCheckout from '../../hooks/useTomanCheckout';

const AlbumDetail = ({ route, navigation }) => {
    const params = route?.params;
    const fileId = params?.id;
    const userToken = useSelector(state => state.auth?.token)
    const user = useSelector(state => state.user?.data)
    const [loader, setLoader] = useState(true)
    const [refreshing, setRefreshing] = useState(false)

    const [data, setData] = useState()
    const [tracks, setTracks] = useState([])
    const [adOnlineExpiresAt, setAdOnlineExpiresAt] = useState(null);
    const [musicIndex, setMusicIndex] = useState(0);
    const [playing, setPlaying] = useState(false);
    const [playNow, setPlayNow] = useState(false);
    const [score, setScore] = useState(0)
    const [message, setemessage] = useState('');
    const insets = useSafeAreaInsets();
    const { t } = useTranslation();
    const { i18n } = useTranslation();
    const lang = i18n.resolvedLanguage ?? i18n.language ?? 'en';
    const NewStyles = useNewStyles(lang);
    const { colors, themeMode } = useAppTheme();

    const [useful, setUseful] = useState(0);
    const [attractive, setAttractive] = useState(0);
    const [weighty, setWeighty] = useState(0);
    const [informative, setInformative] = useState(0);
    const [finalPrice, setFinalPrice] = useState();
    const [saved, setSaved] = useState(false);
    const [like, setLike] = useState(false);
    const [isMine, setIsMine] = useState(false);
    const [hasFullAlbumPurchase, setHasFullAlbumPurchase] = useState(false);
    const ownershipScope = userToken ? JSON.stringify([userToken, fileId]) : null;
    const ownershipScopeRef = useRef(ownershipScope);
    ownershipScopeRef.current = ownershipScope;
    const ownershipRequestRef = useRef(0);
    const [checkedOwnershipScope, setCheckedOwnershipScope] = useState(null);
    const ownershipReady = !userToken || checkedOwnershipScope === ownershipScope;
    const [paymodal, setPayModal] = useState(false)
    const [addLoader, setAddLoader] = useState(false)
    const [fileGalleryId, setFileGalleryId] = useState()
    const [visible, setVisible] = useState(false)
    const [visiblePlayer, setVisiblePlayer] = useState(false)
    const [text, setText] = useState();
    const [textBtn, setTextBtn] = useState();
    const [deleteModal, setDeleteModal] = useState(false);
    const [loading, setLoading] = useState(false);
    const [tracksLoader, setTracksLoader] = useState(true);
    const { showModal } = useLoginModal();
    const [comments, setComments] = useState([])
    const [myComment, setMyComments] = useState()
    const { payWithCrypto } = useCryptoCheckout(userToken, () => {
        setPayModal(false);
        checkLikedSaved();
        dispatch(fetchUser(userToken));
        queryClient.invalidateQueries({ queryKey: ['my-albums'] });
        navigation.navigate('MainLayout', { screen: 'MyLibrary', params: { screen: 'MyAlbum' } });
    });

    useEffect(() => {
        CaptureProtection.prevent();
        return () => {
            CaptureProtection.allow();
        };
    }, []);
    const dispatch = useDispatch()
    const checkout = useTomanCheckout('file_purchase', userToken, user?.id, lang, () => {
        setPayModal(false);
        checkLikedSaved();
        dispatch(fetchUser(userToken));
        queryClient.invalidateQueries({ queryKey: ['my-files'] });
        queryClient.invalidateQueries({ queryKey: ['my-albums'] });
        fetchTrackList();
        if (navigation.isFocused()) {
            setText(t('The file purchase was successful.'));
            setTextBtn(t('My Albums'));
            setVisible(true);
        } else {
            showToastOrAlert(t('The file purchase was successful.'));
        }
    }, fileId);

    useEffect(() => {
        if (checkout.message && checkout.message !== 'Content payment is awaiting confirmation.'
            && navigation.isFocused()) {
            showToastOrAlert(t(checkout.message));
        }
    }, [checkout.message, navigation, t]);

    const resumePendingPayment = () => {
        if (checkout.loading) return;
        if (!checkout.ready) {
            if (checkout.message) checkout.retryRestore();
            return;
        }
        if (checkout.message === 'Content payment requires support review.') {
            showToastOrAlert(t(checkout.message));
            return;
        }
        checkout.pay();
    };

    const gateWayPayment = async () => {
        if (!checkout.ready || checkout.loading) return;
        setPayModal(false);
        await checkout.pay({ file_id: fileId, amount_toman: finalPrice });
    };
    const walletPayment = () => {
        setPayModal(false)
        setLoader(true)
        axios.post(`${uri}/walletPayment`, { file_id: fileId, amount_toman: Number(finalPrice) }, { headers: { 'Accept': 'application/json', 'Authorization': `Bearer ${userToken}` } })
            .then((res) => {
                queryClient.invalidateQueries({ queryKey: ['my-albums'] });
                console.log(res?.data);
                showToastOrAlert(t("The file purchase was successful."))
                navigation.navigate('MainLayout', { screen: 'MyLibrary', params: { screen: 'MyAlbum' } })
            })
            .catch((err) => {
                handleError(err)
            })
            .finally(() => {
                setLoader(false)
                dispatch(fetchUser(userToken))
            })
    }


    const renderUserComments = useCallback(({ item }) => {
        return (
            <View style={[{ paddingBottom: 20, marginBottom: 20, backgroundColor: colors.surface, marginVertical: 3, borderRadius: 10, padding: 10 }, NewStyles.shadow]}>

                <View style={[NewStyles.row, { marginTop: 10, alignItems: 'flex-start' }]}>
                    <Avatar image={item?.user?.profile_photo_path} />
                    <View style={{ marginLeft: 40, }}>
                        <View style={[NewStyles.rowWrapper, { marginHorizontal: 10, width: '90%' }]}>
                            <Text style={[NewStyles.text10]}>{item?.user?.fname} {item?.user?.lname}</Text>
                            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                <StarIcon color={themeColor12.bgColor(1)} width={11} height={11} />
                                <Text style={[NewStyles.text10, { marginHorizontal: 2 }]}>{item.rate} </Text>
                            </View>
                        </View>
                        <View style={[NewStyles.row, { flexWrap: 'wrap', marginTop: 10 }]}>
                            {item.useful == 1 &&
                                <View style={styles.moodContainer}>
                                    <Text style={[styles.txtMood, { color: colors.text, fontFamily: langIsRTL(lang) ? 'VazirBold' : 'VazirThin' }]}>مفیدبود🙂</Text>
                                </View>
                            }

                            {item.weighty == 1 &&
                                <View style={styles.moodContainer}>
                                    <Text style={[styles.txtMood, { color: colors.text, fontFamily: langIsRTL(lang) ? 'VazirBold' : 'VazirThin' }]}>پرباربود🤔</Text>
                                </View>
                            }
                            {item.attractive == 1 &&
                                <View style={styles.moodContainer}>
                                    <Text style={[styles.txtMood, { color: colors.text, fontFamily: langIsRTL(lang) ? 'VazirBold' : 'VazirThin' }]}>جذاب بود🧐</Text>
                                </View>
                            }
                            {item.informative == 1 &&
                                <View style={styles.moodContainer}>
                                    <Text style={[styles.txtMood, { color: colors.text, fontFamily: langIsRTL(lang) ? 'VazirBold' : 'VazirThin' }]}>آموزنده بود🤓</Text>
                                </View>
                            }
                        </View>
                    </View>
                </View>
                <View style={{ padding: 10, borderRadius: 8, marginTop: 10, marginHorizontal: 10 }}>
                    <Text style={NewStyles.text10}>{item.comment}</Text>
                </View>
            </View>
        )

    }, [comments, colors, NewStyles]);


    const fetchFileComment = () => {
        axios.post(`${uri}/fetchFileComment`, { file_id: fileId })
            .then((res) => {
                setComments(res?.data);
            })
            .catch((err) => {
                handleError(err)
            })
    }

    const fetchTrackList = () => {
        axios.post(`${uri}/fetchTrackList`, { file_id: fileId, user_id: user?.id }, { headers: { 'Accept': 'application/json', 'Authorization': `Bearer ${userToken}` } })
            .then((res) => {
                setTracks(res?.data);
            })
            .catch((err) => {
                handleError(err)
            })
            .finally(() => {
                setTracksLoader(false);
                setAddLoader(false)
            })
    }

    const addToAlbumCart = (file_gallery_id) => {
        setFileGalleryId(file_gallery_id)
        setAddLoader(true)
        axios.post(`${uri}/addToAlbumCart`, { file_gallery_id: file_gallery_id, publisher_id: data?.publisher_id }, { headers: { 'Accept': 'application/json', 'Authorization': `Bearer ${userToken}`, 'Accept-Language': lang } })
            .then((res) => {
                console.log(res?.data);
                fetchTrackList();
            })
            .catch((err) => {
                setAddLoader(false)
                handleError(err)
            })
            .finally(() => {

                setFileGalleryId()
            })

    }


    const submitRate = () => {
        axios.post(`${uri}/submitRate`, { rate: score, comment: message, file_id: fileId, useful: useful, attractive: attractive, weighty: weighty, informative: informative }, { headers: { 'Accept': 'application/json', 'Authorization': `Bearer ${userToken}` } })
            .then((res) => {

                showToastOrAlert(t(res?.data?.message));
                checkLikedSaved();
                setScore(null)
                setemessage(null)
                setUseful(0);
                setAttractive(0);
                setWeighty(0);
                setInformative(0);
            })
            .catch((err) => {
                handleError(err)
            })
            .finally(() => {
                setLoading(false)
            })
    }


    const checkLikedSaved = () => {
        if (!userToken || !fileId) return;
        const requestId = ++ownershipRequestRef.current;
        const scope = ownershipScope;
        return axios.post(`${uri}/checkLikedSaved`, { id: fileId }, { headers: { 'Accept': 'application/json', 'Authorization': `Bearer ${userToken}` } })
            .then((res) => {
                if (requestId !== ownershipRequestRef.current || scope !== ownershipScopeRef.current) return;
                if (res?.data?.liked == 1) {
                    setLike(true)
                } else {
                    setLike(false)
                }
                if (res?.data?.saved == 1) {
                    setSaved(true)
                } else {
                    setSaved(false)
                }

                setIsMine(res?.data?.is_mine == 1);
                setHasFullAlbumPurchase(res?.data?.has_full_album_purchase == 1);
                setMyComments(res?.data?.comment)
                setCheckedOwnershipScope(scope);
            })
            .catch((err) => {
                handleError(err)
            })
    }


    const likeFile = () => {
        axios.post(`${uri}/likeFile`, { id: fileId }, { headers: { 'Accept': 'application/json', 'Authorization': `Bearer ${userToken}` } })
            .then((res) => {
                setLike(pre => !pre)
            })
            .catch((err) => {
                handleError(err)
            })
            .finally(() => {

            })
    }

    const handleLikeFile = useCallback(() => {
        if (user && userToken) likeFile();
        else showModal();
    }, [user, userToken]);
    const handleSaveFile = useCallback(() => {
        if (user && userToken) saveFile();
        else showModal();
    }, [user, userToken]);

    const saveFile = () => {
        axios.post(`${uri}/saveFile`, { id: fileId }, { headers: { 'Accept': 'application/json', 'Authorization': `Bearer ${userToken}` } })
            .then((res) => {
                setSaved(pre => !pre)
            })
            .catch((err) => {
                handleError(err)
            })
            .finally(() => {

            })
    }

    const fetchFileDetail = () => {
        axios.post(`${uri}/fetchFileDetail`, { id: fileId })
            .then((res) => {
                setData(res?.data)
                if (res?.data?.discounted_price) {
                    setFinalPrice(res?.data?.discounted_price)
                } else {
                    setFinalPrice(res?.data?.price)
                }
            })
            .catch(err => {
                console.log('====================================');
                console.log(err);
                console.log('====================================');
                handleError(err)
            })
            .finally(() => {
                setLoader(false)
                setRefreshing(false)
            })
    }

    const deleteComment = () => {
        setLoader(true)
        axios.post(`${uri}/deleteFileComment`, { file_id: fileId }, { headers: { 'Accept': 'application/json', 'Authorization': `Bearer ${userToken}` } })
            .then((res) => {
                showToastOrAlert(t(res?.data?.message))
            })
            .catch((err) => {
                handleError(err);
            })
            .finally(() => {
                checkLikedSaved()
                setLoader(false);

            })
    }
    const shareFile = async () => {
        try {
            const fromUrl = encodeURI(`${dlUrl}/${data?.image_gallery?.image_path}`);
            await shareContent({
                title: t("Share"),
                message: t('{{title}} has been received from Solfabook.\nSolfabook; your always-on music library \nhttps://solfabook.com/product/{{fileId}}', { title: data?.title, fileId: data?.id }),
                originalUrl: fromUrl,
            });
        } catch (error) {
            console.log('Error =>', error);
        }
    };
    useFocusEffect(useCallback(() => {
        fetchFileDetail()
        fetchFileComment()
        fetchTrackList()
        if (userToken) checkLikedSaved()
        else {
            setIsMine(false);
            setHasFullAlbumPurchase(false);
            setCheckedOwnershipScope(null);
        }
        const subscription = AppState.addEventListener('change', state => {
            if (state === 'active' && userToken) checkLikedSaved();
        });
        return () => {
            subscription.remove();
            ownershipRequestRef.current++;
        };
    }, [fileId, userToken, user?.active_subscription]))

    useFocusEffect(useCallback(() => {
        let alive = true;
        if (!userToken) { setAdOnlineExpiresAt(null); return () => { alive = false; }; }
        axios.get(`${uri}/me/entitlements`, { headers: { Authorization: `Bearer ${userToken}` } })
            .then(({ data: ent }) => { if (alive) setAdOnlineExpiresAt((ent?.ad_online_access && ent?.online_streaming_ready) ? ent?.ad_access_expires_at : null); })
            .catch(() => { if (alive) setAdOnlineExpiresAt(null); });
        return () => { alive = false; };
    }, [userToken]));
    const ownsAlbum = Boolean(userToken && ownershipReady &&
        (data?.need_subscription == 1 ? isMine : hasFullAlbumPurchase));
    if (loader) {
        return (
            <Loader />
        )
    }
    return (
        <SafeAreaView edges={{ top: 'off', bottom: 'additive' }} style={NewStyles.container}>
            <KeyboardAvoidingView behavior={'padding'}
                keyboardVerticalOffset={Platform.OS === 'android' ? insets.bottom + 20 : insets.bottom + 60}
                style={{ flex: 1 }} >
                <ScrollView refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => {
                    setRefreshing(true)
                    fetchFileDetail()
                    fetchFileComment()
                    if (userToken) {
                        checkLikedSaved();
                    }
                }} />} showsVerticalScrollIndicator={false} keyboardDismissMode='none' >


                    <View style={[{ width: '100%', backgroundColor: themeColor1.bgColor(0.2), paddingTop: 10, paddingBottom: 25 }, NewStyles.row]}>
                        <View style={{ flex: 1 }}></View>
                        <View style={[{ flex: 2 }, NewStyles.center]}>
                            <View style={[NewStyles.shadow, { backgroundColor: colors.surface, elevation: 15, shadowColor: themeColor10.bgColor(1) }]}>
                                <Image
                                    source={{ uri: `${dlUrl}/${data?.image_gallery?.image_path}` }} style={[{ width: '100%', aspectRatio: 1, }]}
                                />
                            </View>
                        </View>
                        <View style={[{ flex: 1 }, NewStyles.center]}>
                            <View>
                                <TouchableOpacity style={{ padding: 8, }} onPress={handleSaveFile}>
                                    {saved ? <BookmarkFillIcon color={themeColor0.bgColor(1)} /> : <BookmarkIcon color={themeColor0.bgColor(1)} />}
                                </TouchableOpacity>
                                <TouchableOpacity style={{ padding: 8 }} onPress={handleLikeFile}>
                                    {like ? <HeartIconFill color={themeColor0.bgColor(1)} /> : <HeartIcon color={themeColor0.bgColor(1)} />}
                                </TouchableOpacity>
                                <TouchableOpacity style={{ padding: 8 }} onPress={() => {
                                    if (Platform.OS === 'ios') {
                                        if (data?.base64) {
                                            shareContent({
                                                title: `اشتراک گذاری`,
                                                message: `${data?.title} را از سل‌فابوک دریافت کنید.\n سل‌فا‌بوک؛ کتابخانه موسیقی همیشه همراهت \nhttps://ios.laravel.solfabook.com/product/${fileId}`,
                                                fileUri: data?.base64,
                                                originalUrl: `${dlUrl}/${data?.image_gallery?.image_path}`,
                                            })
                                        }
                                    } else {
                                        shareFile()
                                    }
                                }}>
                                    <ShareIcon color={themeColor0.bgColor(1)} />
                                </TouchableOpacity>
                            </View>
                        </View>
                    </View>
                    <View>

                        <Text style={[NewStyles.title10, { textAlign: 'center', marginTop: 20, marginBottom: 10 }]}>{data?.title}</Text>
                        {(data?.publisher?.name) &&
                            <View style={[NewStyles.center, NewStyles.row, { marginBottom: 10 }]}>
                                <Text style={[NewStyles.text10]}>{t('Publisher')}: </Text>
                                <TouchableOpacity style={[NewStyles.row, NewStyles.center]} onPress={() => {

                                    navigation.navigate('PublisherProfile', { publisher: data?.publisher })

                                }}>
                                    <Text style={NewStyles.text10}>{data?.publisher?.name}</Text>
                                    <Image source={{ uri: `${imageUri}/${data?.publisher?.profile_photo_path}` }} style={{ height: 35, width: 35 }} />
                                </TouchableOpacity>
                            </View>
                        }
                        {
                            data?.publish_date &&
                            <Text style={[NewStyles.text10, { textAlign: 'center' }]}>{t('Publication date')}: {data?.publish_date.replaceAll('-', '/')}</Text>
                        }

                        <View style={{ paddingHorizontal: '5%' }}>
                            <View style={{backgroundColor: themeColor0.bgColor(0.1), padding: 10, borderRadius: 8, marginVertical: 10, borderWidth: 1, borderColor: themeColor0.bgColor(1)}}>
                                <Text style={[NewStyles.text, { textAlign: 'center'}]}>{t("Albums within the Selfabook application can only be played and accessed via the app's own built-in player.")}</Text>
                            </View>

                            {ownershipReady && (!ownsAlbum ?
                                <Pressable style={[styles.button, NewStyles.center, NewStyles.shadow, NewStyles.border8,]} onPress={() => {
                                    if (!user || !userToken) {
                                        showModal()
                                    } else if (checkout.pending || checkout.loading || !checkout.ready) {
                                        resumePendingPayment();
                                    } else if (data?.need_subscription == 1) {
                                        if (user?.active_subscription == 1) walletPayment()
                                        else navigation.navigate('Subscription')
                                    } else if (finalPrice == 0) {
                                        walletPayment()
                                    } else {
                                        if (checkout.ready && !checkout.loading) setPayModal(true)
                                    }
                                }}>
                                    {data?.need_subscription == 1 && !checkout.pending ?
                                        <Text style={NewStyles.title4}>{user && userToken && user?.active_subscription == 1 ? t('Get') : t('Buy subscription')}</Text> :
                                        <>
                                            {!checkout.pending && finalPrice == 0 && <Text style={NewStyles.title4}>{t("Get free")}</Text>}
                                            {(checkout.pending || finalPrice > 0) &&
                                                <View style={[NewStyles.row, { height: 45, gap: 5 }]}>
                                                    <Text style={NewStyles.title4}>{t(checkout.pending ? 'Continue content payment' : 'Buy')}</Text>
                                                    <View style={{ height: '50%', width: 2, backgroundColor: colors.surface, marginHorizontal: 5 }} />
                                                    <View style={[NewStyles.row, { gap: 5 }]}>
                                                        <View>
                                                            {!checkout.pending && data?.discounted_price && <Text style={[NewStyles.discountText, NewStyles.text4, { fontSize: 12 }]}>{formatPrice(data?.price)}</Text>}
                                                            <Text style={NewStyles.text4}>{formatPrice(checkout.pending?.amount_toman ?? finalPrice)}</Text>
                                                        </View>
                                                        <Text style={NewStyles.text4}>{t('currency')}</Text>
                                                    </View>
                                                </View>}
                                        </>}
                                </Pressable> :
                                <Button title={t('View File')} onPress={() => navigation.navigate('MusicPlayer', { file: data })} />)}
                            {ownershipReady && !ownsAlbum && data?.need_subscription == 0 && (
                                <UsdtPurchaseButton
                                    price={data?.usdt_price}
                                    onPress={async () => {
                                        if (!user || !userToken) {
                                            showModal();
                                            return;
                                        }
                                        if (checkout.pending || checkout.loading) {
                                            showToastOrAlert(t('Content payment is awaiting confirmation.'));
                                            return;
                                        }
                                        await payWithCrypto(fileId);
                                    }}
                                />
                            )}
                            {data?.is_shop == 1 && <Button title={t("Get a printed copy")} customStyle={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: themeColor0.bgColor(1), marginTop: 0 }} onPress={() => {
                                Linking.openURL(data?.pay_link ? `${data?.pay_link}` : `${mainUri}/product/${fileId}`)
                            }} textStyle={{ color: themeMode === 'dark' ? colors.text : colors.primaryText }} />}

                            {(data?.des || data?.description) && <View style={{ alignItems: langIsRTL(lang) ? 'flex-end' : 'flex-start' }}>
                                <Text style={[styles.sectiontitle, { color: colors.text, textAlign: langIsRTL(lang) ? 'right' : 'left', marginVertical: 10, fontFamily: langIsRTL(lang) ? 'VazirBold' : 'VazirThin' }]}>{t("About the album")}</Text>
                                <View style={{ borderWidth: StyleSheet.hairlineWidth, borderColor: themeColor0.bgColor(1), backgroundColor: colors.surface, width: '100%', padding: 10, borderRadius: 8 }}>
                                    <RichDescription value={data?.des ? data?.des : data?.description} style={NewStyles.text10} numberOfLines={3} lang={lang} />
                                    <TouchableOpacity style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 10 }} onPress={() => {
                                        navigation.navigate('FullDescription', { des: data?.des, description: data?.description, categoryName: data?.album_category?.title })
                                    }}>
                                        <Ionicons size={16} name='chevron-back' color={themeColor0.bgColor(1)} />
                                        <Text style={[NewStyles.text, { color: themeMode === 'dark' ? colors.text : colors.primaryText }]}>{t("Full description")}</Text>
                                    </TouchableOpacity>
                                </View>
                            </View>}
                            {tracks?.length > 0 &&
                                <View style={{ gap: 10 }}>
                                    <View style={{ alignItems: langIsRTL(lang) ? 'flex-end' : 'flex-start' }}>
                                        <Text style={[styles.sectiontitle, { color: colors.text, textAlign: langIsRTL(lang) ? 'right' : 'left', marginTop: 20, marginBottom: 10, fontFamily: langIsRTL(lang) ? 'VazirBold' : 'VazirThin' }]}>{t("Album tracks")}</Text>
                                    </View>
                                    {
                                        tracks?.map((item, index) => {
                                            return (
                                                <View key={item?.id} style={{}}>
                                                    <View style={NewStyles.rowWrapper}>
                                                        <View style={[NewStyles.row, { gap: 10, flex: 1 }]}>
                                                            <ImageBackground
                                                                style={[{ width: 70, height: 70 }, NewStyles.center]}
                                                                source={[{ uri: `${dlUrl}/${data?.image_gallery?.image_path}` }]}
                                                                imageStyle={[NewStyles.border10, NewStyles.shadow]}
                                                            >
                                                                <LinearGradient
                                                                    colors={['transparent', themeColor10.bgColor(0.3), 'transparent']}
                                                                    style={[NewStyles.border10, { height: '100%', width: '100%' }, NewStyles.center]}
                                                                >
                                                                    <TouchableOpacity
                                                                        onPress={() => {
                                                                            setVisiblePlayer(true);
                                                                            setMusicIndex((prevIndex) => {
                                                                                if (prevIndex === index) {
                                                                                    setPlaying((p) => !p);
                                                                                    return prevIndex;
                                                                                } else {
                                                                                    setPlaying(true);
                                                                                    return index;
                                                                                }
                                                                            });
                                                                        }}
                                                                    >
                                                                        <Ionicons
                                                                            name={playing && musicIndex === index ? 'pause-circle' : 'play-circle'}
                                                                            color={themeColor4.bgColor(0.8)}
                                                                            size={36}
                                                                        />
                                                                    </TouchableOpacity>
                                                                </LinearGradient>
                                                            </ImageBackground>
                                                            <View style={{ flex: 1 }}>
                                                                <Text style={[NewStyles.text10, { width: '90%', }]} >{item?.title}</Text>
                                                                <Text style={[NewStyles.text10, { width: '90%', }]}>{data?.publisher?.name}</Text>
                                                                {!!item?.duration && (
                                                                    <Text style={[NewStyles.text3, { fontSize: 12 }]}>{item?.duration}</Text>
                                                                )}
                                                            </View>
                                                        </View>
                                                        {ownershipReady && !ownsAlbum && data?.need_subscription != 1 && !item?.is_purchased && (Number(item?.discounted_price ?? item?.price) > 0 || Number(item?.usdt_price) > 0) && <TouchableOpacity disabled={addLoader} style={[{ paddingVertical: 5, width: 100, borderWidth: 1, borderColor: themeColor0.bgColor(1), borderRadius: 5 }, NewStyles.center]}
                                                            onPress={() => {
                                                                if (item?.in_cart == 0) {
                                                                    addToAlbumCart(item?.id)
                                                                } else {
                                                                    navigation.navigate('AlbumCart')
                                                                }
                                                            }}
                                                        >
                                                            {
                                                                ((addLoader && fileGalleryId == item?.id)) ? <ActivityIndicator size="small" color={themeColor0.bgColor(1)} /> :
                                                                    item?.in_cart == 0 ? <View>
                                                                        {Number(item?.discounted_price ?? item?.price) > 0 && <Text style={[NewStyles.text, { color: themeMode === 'dark' ? colors.text : colors.primaryText }]}>{formatPrice(item?.discounted_price ?? item?.price)} {t("currency unit")}</Text>}
                                                                        {Number(item?.usdt_price) > 0 && <Text style={[NewStyles.text3, { marginTop: 3 }]}>{Number(item.usdt_price).toFixed(2)} USDT</Text>}
                                                                        {Number(item?.discounted_price) > 0 && Number(item?.price) > Number(item?.discounted_price) && <Text style={[NewStyles.text3, { textDecorationStyle: 'solid', textDecorationLine: 'line-through', fontSize: 12, textAlign: 'center' }]}>{formatPrice(item?.price)} {t("currency unit")}</Text>}
                                                                    </View> :
                                                                        <Ionicons
                                                                            name={"cart-outline"}
                                                                            size={24}
                                                                            color={themeColor0.bgColor(1)}
                                                                        />
                                                            }
                                                        </TouchableOpacity>}
                                                    </View>
                                                </View>
                                            )
                                        })
                                    }

                                </View>
                            }
                        </View>

                        <View style={{ paddingHorizontal: '5%' }}>
                            <View style={NewStyles.rowWrapper}>
                                <View style={{ alignItems: langIsRTL(lang) ? 'flex-end' : 'flex-start' }}>
                                    <Text style={[styles.sectiontitle, { color: colors.text, textAlign: langIsRTL(lang) ? 'right' : 'left', marginTop: 20, marginBottom: 10, fontFamily: langIsRTL(lang) ? 'VazirBold' : 'VazirThin' }]}>{t("Album rating")}</Text>
                                </View>
                                <View style={[NewStyles.rowWrapper]}>
                                    <View style={[NewStyles.row]}>
                                        <Text style={{ fontFamily: langIsRTL(lang) ? 'VazirBold' : 'VazirThin', }}><Text style={{ fontSize: 11, color: colors.textSecondary }}>{t("From {{num}} rates", { num: data?.file_comment_count })}</Text></Text>
                                        {data?.file_comment_avg_rate >= 1 ? <StarIcon color={themeColor12.bgColor(1)} height='15' width='15' /> : <EmptyStarIcon height='15' width='15' color={themeColor12.bgColor(1)} />}
                                        {data?.file_comment_avg_rate >= 2 ? <StarIcon color={themeColor12.bgColor(1)} height='15' width='15' /> : <EmptyStarIcon height='15' width='15' color={themeColor12.bgColor(1)} />}
                                        {data?.file_comment_avg_rate >= 3 ? <StarIcon color={themeColor12.bgColor(1)} height='15' width='15' /> : <EmptyStarIcon height='15' width='15' color={themeColor12.bgColor(1)} />}
                                        {data?.file_comment_avg_rate >= 4 ? <StarIcon color={themeColor12.bgColor(1)} height='15' width='15' /> : <EmptyStarIcon height='15' width='15' color={themeColor12.bgColor(1)} />}
                                        {data?.file_comment_avg_rate >= 5 ? <StarIcon color={themeColor12.bgColor(1)} height='15' width='15' /> : <EmptyStarIcon height='15' width='15' color={themeColor12.bgColor(1)} />}
                                    </View>
                                </View>
                            </View>

                        </View>

                        <View style={[{ paddingHorizontal: '5%', marginVertical: 10 }]}>
                            {!myComment && <>
                                <View style={[NewStyles.rowWrapper, { paddingVertical: 10, width: '45%', alignSelf: 'flex-end' }]}>
                                    <TouchableOpacity style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }} onPress={() => { setScore(1) }}>
                                        <EmptyStarIcon colorfill={score >= 1 ? themeColor0.bgColor(1) : colors.background} color={themeColor0.bgColor(1)} />
                                    </TouchableOpacity>
                                    <TouchableOpacity style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }} onPress={() => { setScore(2) }}>
                                        <EmptyStarIcon colorfill={score >= 2 ? themeColor0.bgColor(1) : colors.background} color={themeColor0.bgColor(1)} />
                                    </TouchableOpacity>
                                    <TouchableOpacity style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }} onPress={() => { setScore(3) }}>
                                        <EmptyStarIcon colorfill={score >= 3 ? themeColor0.bgColor(1) : colors.background} color={themeColor0.bgColor(1)} />
                                    </TouchableOpacity>
                                    <TouchableOpacity style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }} onPress={() => { setScore(4) }}>
                                        <EmptyStarIcon colorfill={score >= 4 ? themeColor0.bgColor(1) : colors.background} color={themeColor0.bgColor(1)} />
                                    </TouchableOpacity>
                                    <TouchableOpacity style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }} onPress={() => { setScore(5) }}>
                                        <EmptyStarIcon colorfill={score >= 5 ? themeColor0.bgColor(1) : colors.background} color={themeColor0.bgColor(1)} />
                                    </TouchableOpacity>
                                </View>

                                <TextInput onChangeText={(text) => { setemessage(text) }} multiline cursorColor={themeColor0.bgColor(1)} placeholderTextColor={colors.textSecondary} style={[{ backgroundColor: colors.inputBackground, borderColor: themeColor1.bgColor(1), borderRadius: 8, height: 150, width: '100%', borderWidth: StyleSheet.hairlineWidth, fontFamily: langIsRTL(lang) ? 'VazirBold' : 'VazirThin', textAlignVertical: 'top', padding: 10, marginBottom: 10, textAlign: langIsRTL(lang) ? 'right' : 'left', color: colors.text }, Platform.OS === 'web' && NewStyles.noZoomInput]} verticalAlign='top' placeholder={t('My opinion about this album...')} />
                                <Button title={t("Post a comment")} loading={loading} customStyle={{ marginTop: 0 }} onPress={() => {
                                    if (user && userToken) {
                                        if (score && message) {
                                            setLoading(true)
                                            submitRate()
                                        } else if (!score) {
                                            Alert.alert('🚫', t("To post a comment, you must give it a rating of 1 to 5 stars."), [{ text: t('Ok') }])
                                        } else {
                                            Alert.alert('🚫', t('To post a comment, you must write your comment!🙄'), [{ text: t('Ok') }])
                                        }
                                    } else {
                                        showModal()
                                    }
                                }} />
                            </>}

                            {myComment &&
                                <View style={[{ paddingBottom: 20, marginBottom: 20, backgroundColor: colors.surface, marginVertical: 2, borderRadius: 10, padding: 10 }, NewStyles.shadow]}>
                                    <View style={[NewStyles.rowWrapper]}>
                                        <View style={[NewStyles.row, NewStyles.center]}>
                                            <Text style={[NewStyles.text10]}>{t("My opinion and rating")}</Text>
                                            <View style={[{ marginHorizontal: 5, paddingHorizontal: 5, paddingVertical: 2, borderRadius: 100 }, myComment.is_show == 0 ? { backgroundColor: themeColor11.bgColor(0.2) } : { backgroundColor: themeColor7.bgColor(0.2) }]}>
                                                <Text style={[{ fontFamily: langIsRTL(lang) ? 'VazirBold' : 'VazirThin', fontSize: 11 }, myComment.is_show == 0 ? { color: colors.warning } : { color: colors.success }]}>{myComment.is_show == 0 ? t('Pending') : t('Published')}</Text>
                                            </View>
                                        </View>
                                        <TouchableOpacity onPress={() => {
                                            setDeleteModal(true)
                                        }}>
                                            <Ionicons name='trash' color={themeColor6.bgColor(1)} size={20} />
                                        </TouchableOpacity>
                                    </View>
                                    <View style={{ flexDirection: 'row-reverse', marginTop: 10, alignItems: 'flex-start' }}>
                                        <Avatar image={user?.profile_photo_path} />
                                        <View style={{ marginLeft: 40, }}>
                                            <View style={[NewStyles.row, { marginHorizontal: 10 }]}>
                                                <View style={{ marginHorizontal: 1 }}>
                                                    <StarIcon color={myComment.rate >= 1 ? themeColor0.bgColor(1) : (themeMode === 'dark' ? colors.textMuted : themeColor1.bgColor(0.5))} />
                                                </View>
                                                <View style={{ marginHorizontal: 1 }}>
                                                    <StarIcon color={myComment.rate >= 2 ? themeColor0.bgColor(1) : (themeMode === 'dark' ? colors.textMuted : themeColor1.bgColor(0.5))} />
                                                </View>
                                                <View style={{ marginHorizontal: 1 }}>
                                                    <StarIcon color={myComment.rate >= 3 ? themeColor0.bgColor(1) : (themeMode === 'dark' ? colors.textMuted : themeColor1.bgColor(0.5))} />
                                                </View>
                                                <View style={{ marginHorizontal: 1 }}>
                                                    <StarIcon color={myComment.rate >= 4 ? themeColor0.bgColor(1) : (themeMode === 'dark' ? colors.textMuted : themeColor1.bgColor(0.5))} />
                                                </View>
                                                <View style={{ marginHorizontal: 1 }}>
                                                    <StarIcon color={myComment.rate >= 5 ? themeColor0.bgColor(1) : (themeMode === 'dark' ? colors.textMuted : themeColor1.bgColor(0.5))} />
                                                </View>
                                            </View>
                                            <View style={[NewStyles.row, { flexWrap: 'wrap', marginTop: 10 }]}>
                                                {myComment.useful == 1 &&
                                                    <View style={styles.moodContainer}>
                                                        <Text style={[styles.txtMood, { color: colors.text, fontFamily: langIsRTL(lang) ? 'VazirBold' : 'VazirThin' }]}>{t('Usefull')}</Text>
                                                    </View>
                                                }

                                                {myComment.weighty == 1 &&
                                                    <View style={styles.moodContainer}>
                                                        <Text style={[styles.txtMood, { color: colors.text, fontFamily: langIsRTL(lang) ? 'VazirBold' : 'VazirThin' }]}>{t('Fruitful')}</Text>
                                                    </View>
                                                }
                                                {myComment.attractive == 1 &&
                                                    <View style={styles.moodContainer}>
                                                        <Text style={[styles.txtMood, { color: colors.text, fontFamily: langIsRTL(lang) ? 'VazirBold' : 'VazirThin' }]}>{t('Fascinating')}</Text>
                                                    </View>
                                                }
                                                {myComment.informative == 1 &&
                                                    <View style={styles.moodContainer}>
                                                        <Text style={[styles.txtMood, { color: colors.text, fontFamily: langIsRTL(lang) ? 'VazirBold' : 'VazirThin' }]}>{t('Informative')}</Text>
                                                    </View>
                                                }
                                            </View>
                                        </View>
                                    </View>
                                    <View style={{ padding: 10, borderRadius: 8, marginTop: 10, marginHorizontal: 10 }}>
                                        <Text style={NewStyles.text10}>{myComment.comment}</Text>
                                    </View>
                                </View>
                            }
                            <View style={{ alignItems: langIsRTL(lang) ? 'flex-end' : 'flex-start' }}>
                                <Text style={[styles.sectiontitle, { color: colors.text, textAlign: langIsRTL(lang) ? 'right' : 'left', marginTop: 20, marginBottom: 10, fontFamily: langIsRTL(lang) ? 'VazirBold' : 'VazirThin' }]}>{t("User comments")}</Text>
                            </View>

                        </View>
                        <FlatList
                            data={comments}
                            contentContainerStyle={{ paddingHorizontal: '5%' }}
                            scrollEnabled={false}
                            showsVerticalScrollIndicator={false}
                            renderItem={renderUserComments}
                        />
                    </View>

                </ScrollView>
            </KeyboardAvoidingView>
            <View>
                <ConfirmationModal confirmationModal={deleteModal} setConfirmationModal={setDeleteModal} title={t('Delete comment')} action={deleteComment} message={t('Are you sure you want to delete your comment?')} />
            </View>
            <View>
                <PaymentModal modal={paymodal} setModal={setPayModal} wallet={checkout.pending ? undefined : walletPayment} payment={checkout.pending ? undefined : gateWayPayment} />
            </View>
            <View>
                <AlertModal visible={visible}
                    text={text}
                    actionMoal={() => {
                        navigation.navigate('MainLayout', { screen: 'MyLibrary', params: { screen: 'MyAlbum' } })
                        setVisible(false)
                    }}
                    setVisible={setVisible}
                    textBtn={textBtn} />
            </View>
            {
                (tracks?.length > 0 && visiblePlayer) && <View style={[{ backgroundColor: themeColor1.bgColor(0.2), paddingBottom: 10 }]}>
                    <View style={[NewStyles.rowWrapper, { paddingVertical: 10 }]}>
                        <Text style={[NewStyles.text10, { paddingHorizontal: 10, flex: 1, fontFamily: 'VazirThin' }]}>{t("You are listening to the demo, for complete access please purchase it.")}</Text>
                        <TouchableOpacity style={{ padding: 10 }} onPress={() => {
                            setVisiblePlayer(false);
                            setPlayNow(false);
                            setPlaying(false)
                        }}>
                            <Ionicons name='close' color={themeColor6.bgColor(1)} size={20} />
                        </TouchableOpacity>
                    </View>
                    <AudioPlayer audio={tracks} setIndex={setMusicIndex} index={musicIndex} playing={playing} setPlaying={setPlaying} playNow={playNow} maxPreviewSeconds={25} artworkUri={data?.image_gallery?.image_path ? `${dlUrl}/${data.image_gallery.image_path}` : undefined} />
                </View>
            }
        </SafeAreaView >
    )
}

export default AlbumDetail

const styles = StyleSheet.create({
    button: {
        backgroundColor: themeColor0.bgColor(1),

        marginBottom: 10,
        height: 50
    },
    sectiontitle: {
        fontSize: 16,
        marginBottom: 15,
        borderLeftColor: themeColor0.bgColor(1),
        borderLeftWidth: 2,
        borderRightColor: themeColor0.bgColor(1),
        borderRightWidth: 2,
        paddingHorizontal: 10,
        marginRight: 15
    },
    seprator: {
        flex: 1,
        borderLeftColor: themeColor0.bgColor(1),
        borderLeftWidth: StyleSheet.hairlineWidth,
        justifyContent: 'center',
        alignItems: 'center'
    },
    tinyText: {
        textAlign: 'center',
        fontFamily: 'VazirBold',
        fontSize: 10
    },
    txtMood: {
        fontSize: 11
    },
    moodContainer: {
        backgroundColor: themeColor1.bgColor(0.1),
        borderRadius: 50,
        padding: 5,
        marginHorizontal: 5,
        marginVertical: 2
    },
})
