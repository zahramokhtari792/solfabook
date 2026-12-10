import { useAppTheme } from '../../context/ThemeProvider';
import { Alert, AppState, FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View, Image, KeyboardAvoidingView, Platform, RefreshControl } from 'react-native'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNewStyles, langIsRTL } from '../../styles/NewStyles';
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
import SampleBookIcon from '../../assets/svg/SampleBookIcon';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import LinearBookIcon from '../../assets/svg/LinearBookIcon';
import AdobIcon from '../../assets/svg/AdobIcon';
import HappyFaceIcon from '../../assets/svg/HappyFaceIcon';
import VideoPictureIcon from './VideoPictureIcon';
import FolderCloudIcon from '../../assets/svg/FolderCloudIcon';
import MoreIcon from '../../assets/svg/MoreIcon';
import StarIcon from '../../assets/svg/StarIcon';
import EmptyStarIcon from '../../assets/svg/EmptyStarIcon';
import * as Linking from "expo-linking";
import ConfirmationModal from './../../components/ConfirmationModal';
import Avatar from '../../components/Avatar';
import PaymentModal from '../../components/PaymentModal';
import UsdtPurchaseButton from '../../components/UsdtPurchaseButton';
import { useCryptoCheckout } from '../../hooks/useCryptoCheckout';
import useTomanCheckout from '../../hooks/useTomanCheckout';
import AlertModal from '../../components/AlertModal';
import { fetchUser } from '../../slices/userSlice';
import { shareContent } from '../../helpers/ShareHelper';
import { queryClient } from '../../lib/queryClient';

const FileDetail = ({ route, navigation }) => {
    const params = route?.params;
    const fileId = params?.id;
    const { i18n } = useTranslation();
    const lang = i18n.resolvedLanguage ?? i18n.language ?? 'en';
    const NewStyles = useNewStyles(lang);
    const { colors, themeMode } = useAppTheme();
    const userToken = useSelector(state => state.auth?.token)
    const user = useSelector(state => state.user?.data)
    const [loader, setLoader] = useState(true)
    const [refreshing, setRefreshing] = useState(false)
    const [data, setData] = useState()
    const [score, setScore] = useState(0)
    const [message, setemessage] = useState('');
    const insets = useSafeAreaInsets();
    const [isMine, setIsMine] = useState(false)
    const ownershipScope = userToken ? JSON.stringify([userToken, fileId]) : null;
    const ownershipScopeRef = useRef(ownershipScope);
    ownershipScopeRef.current = ownershipScope;
    const ownershipRequestRef = useRef(0);
    const [checkedOwnershipScope, setCheckedOwnershipScope] = useState(null);
    const ownershipReady = !userToken || checkedOwnershipScope === ownershipScope;
    const { t } = useTranslation()
    const mood = [{ id: 1, name: t("Usefull") }, { id: 2, name: t("Fruitful") }, { id: 3, name: t("Fascinating") }, { id: 4, name: t('Informative') }]
    const [useful, setUseful] = useState(0);
    const [attractive, setAttractive] = useState(0);
    const [weighty, setWeighty] = useState(0);
    const [informative, setInformative] = useState(0);
    const [finalPrice, setFinalPrice] = useState();
    const [saved, setSaved] = useState(false);
    const [like, setLike] = useState(false);
    const [paymodal, setPayModal] = useState(false)
    const [visible, setVisible] = useState(false)
    const [text, setText] = useState();
    const [textBtn, setTextBtn] = useState();
    const [deleteModal, setDeleteModal] = useState(false);
    const [loading, setLoading] = useState(false);
    const { showModal } = useLoginModal();
    const [comments, setComments] = useState([])
    const [myComment, setMyComments] = useState()
    const dispatch = useDispatch()
    const { payWithCrypto } = useCryptoCheckout(userToken, () => {
        setPayModal(false);
        checkLikedSaved();
        dispatch(fetchUser(userToken));
        queryClient.invalidateQueries({ queryKey: ['my-files'] });
        queryClient.invalidateQueries({ queryKey: ['my-albums'] });
    });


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



    const checkout = useTomanCheckout('file_purchase', userToken, user?.id, lang, () => {
        setPayModal(false);
        checkLikedSaved();
        dispatch(fetchUser(userToken));
        queryClient.invalidateQueries({ queryKey: ['my-files'] });
        queryClient.invalidateQueries({ queryKey: ['my-albums'] });
        
        if (navigation.isFocused()) {
            setText(t('The file purchase was successful.'));
            setTextBtn(t('My Files'));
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
                if (finalPrice == 0) {
                    showToastOrAlert(t("The operation was successful."))
                } else {

                    showToastOrAlert(t("The file purchase was successful."))
                }
                navigation.navigate('MainLayout', { screen: 'MyLibrary', params: { screen: 'MyFiles' } })
                queryClient.invalidateQueries({ queryKey: ['my-files'] });
            })
            .catch((err) => {
                handleError(err)
            })
            .finally(() => {
                setLoader(false);
                dispatch(fetchUser(userToken));
            })
    }

    const renderMoodItem = useCallback(({ item }) => {
        return (
            <TouchableOpacity style={[{ borderRadius: 50, padding: 5, backgroundColor: themeColor1.bgColor(0.1) }, (item.id == 1 && useful == 1) && { backgroundColor: themeColor0.bgColor(1) }, (item.id == 2 && weighty == 1) && { backgroundColor: themeColor0.bgColor(1) }, (item.id == 3 && attractive == 1) && { backgroundColor: themeColor0.bgColor(1) }, (item.id == 4 && informative == 1) && { backgroundColor: themeColor0.bgColor(1) }]} onPress={() => {
                switch (item.id) {
                    case 1:
                        if (useful == 1) {
                            setUseful(0);
                        } else {
                            setUseful(1);
                        }
                        break;
                    case 2:
                        if (weighty == 1) {
                            setWeighty(0)
                        } else {

                            setWeighty(1);
                        }

                        break;
                    case 3:
                        if (attractive == 1) {
                            setAttractive(0)
                        } else {

                            setAttractive(1);
                        }
                        break;
                    case 4:
                        if (informative == 1) {
                            setInformative(0)
                        } else {

                            setInformative(1);
                        }
                        break;
                    default:
                        break;
                }
            }}>
                <Text style={[NewStyles.text10, {}, (item.id == 1 && useful == 1) && { color: colors.onPrimary }, (item.id == 2 && weighty == 1) && { color: colors.onPrimary }, (item.id == 3 && attractive == 1) && { color: colors.onPrimary }, (item.id == 4 && informative == 1) && { color: colors.onPrimary }]}>{item.name}</Text>
            </TouchableOpacity>
        )

    }, [useful, weighty, attractive, informative, NewStyles, colors]);
    const renderUserComments = useCallback(({ item }) => {
        return (
            <View style={[{ paddingBottom: 20, marginBottom: 20, backgroundColor: colors.surface, marginVertical: 3, borderRadius: 10, padding: 10 }, NewStyles.shadow]}>

                <View style={[NewStyles.row, { marginTop: 10, alignItems: langIsRTL(lang) ? 'flex-start' : 'flex-end' }]}>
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
                                    <Text style={[styles.txtMood, { color: colors.text, fontFamily: langIsRTL(lang) ? 'VazirBold' : 'VazirThin', }]}>مفیدبود🙂</Text>
                                </View>
                            }

                            {item.weighty == 1 &&
                                <View style={styles.moodContainer}>
                                    <Text style={[styles.txtMood, { color: colors.text, fontFamily: langIsRTL(lang) ? 'VazirBold' : 'VazirThin', }]}>پرباربود🤔</Text>
                                </View>
                            }
                            {item.attractive == 1 &&
                                <View style={styles.moodContainer}>
                                    <Text style={[styles.txtMood, { color: colors.text, fontFamily: langIsRTL(lang) ? 'VazirBold' : 'VazirThin', }]}>جذاب بود🧐</Text>
                                </View>
                            }
                            {item.informative == 1 &&
                                <View style={styles.moodContainer}>
                                    <Text style={[styles.txtMood, { color: colors.text, fontFamily: langIsRTL(lang) ? 'VazirBold' : 'VazirThin', }]}>آموزنده بود🤓</Text>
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
                if (res?.data?.is_mine == 1) {
                    setIsMine(true)
                } else {
                    setIsMine(false)
                }

                setMyComments(res?.data?.comment)
                setCheckedOwnershipScope(scope);
            })
            .catch((err) => {
                console.log(err, 'ss');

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
                handleError(err)
            })
            .finally(() => {
                setLoader(false)
                setRefreshing()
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


    useFocusEffect(useCallback(() => {
        fetchFileDetail()
        fetchFileComment()
        if (userToken) checkLikedSaved();
        else {
            setIsMine(false);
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
    const ownsFile = Boolean(userToken && ownershipReady && isMine);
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
                                    source={{ uri: `${dlUrl}/${data?.image_gallery?.image_path}` }} style={[{ width: 155, height: 211.5, }]}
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
                                                title: t('Share'),
                                                message: lang == 'fa' ? `${data?.title} را از سل‌فابوک دریافت کنید.\n سل‌فا‌بوک؛ کتابخانه موسیقی همیشه همراهت \nhttps://ios.laravel.solfabook.com/product/${fileId}` : `${data?.title}`,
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

                        <Text style={[NewStyles.title10, { textAlign: 'center', marginTop: 20, marginBottom: 10, paddingHorizontal: '5%' }]}>{data?.title}</Text>
                        <View style={[NewStyles.row, NewStyles.center]}>
                            {data?.writer?.name &&
                                <TouchableOpacity onPress={() => {
                                    navigation.navigate('ShowFileByWho', {
                                        role_id: data?.writer_id,
                                        role: 'writer',
                                        role_name: data?.writer?.name,
                                    })
                                }}>
                                    <Text style={NewStyles.text10}>{data?.writer?.name}</Text>
                                </TouchableOpacity>
                            }
                            {(data?.writer?.name) &&
                                <View style={{ height: 20, width: 2, backgroundColor: themeColor0.bgColor(1), marginHorizontal: 5 }} />
                            }
                            {data?.translator?.name &&
                                <TouchableOpacity onPress={() => {
                                    navigation.navigate('ShowFileByWho', {
                                        role_id: data?.translator_id,
                                        role: 'translator',
                                        role_name: data?.translator?.name,
                                    })
                                }}>
                                    <Text style={NewStyles.text10}>{data?.translator?.name}</Text>
                                </TouchableOpacity>
                            }
                            {(data?.translator?.name) &&
                                <View style={{ height: 20, width: 2, backgroundColor: themeColor0.bgColor(1), marginHorizontal: 5 }} />
                            }
                            <TouchableOpacity onPress={() => {
                                navigation.navigate('MoreAboutFile2', { data: data })
                            }}>
                                <Text style={NewStyles.text1}>{t('More')}</Text>
                            </TouchableOpacity>
                        </View>
                        {(data?.publisher?.name) &&
                            <View style={[NewStyles.center, NewStyles.row, { marginVertical: 10 }]}>
                                <Text style={[NewStyles.text10]}>{t('Publisher')}: </Text>
                                <TouchableOpacity style={[NewStyles.row, NewStyles.center]} onPress={() => {

                                    navigation.navigate('PublisherProfile', { publisher: data?.publisher })

                                }}>
                                    <Text style={NewStyles.text10}>{data?.publisher?.name}</Text>
                                    <Image source={{ uri: `${imageUri}/${data?.publisher?.profile_photo_path}` }} style={{ height: 35, width: 35 }} />
                                </TouchableOpacity>
                            </View>
                        }

                        <View style={{ paddingHorizontal: '5%' }}>

                            {data?.sample_files?.length > 0 &&
                                <Pressable style={[styles.button, NewStyles.center, NewStyles.shadow, NewStyles.border8, { backgroundColor: colors.surface, borderWidth: 1, borderColor: themeColor0.bgColor(1) }]} onPress={() => {
                                    navigation.navigate('SamplePDFReader', { sample_files: data?.sample_files })
                                }}>
                                    <View style={[NewStyles.row, { gap: 5 }]}>
                                        <Text style={[NewStyles.text, { color: themeMode === 'dark' ? colors.text : colors.primaryText }]}>
                                            {t("Study the book sample")}
                                        </Text>
                                        <SampleBookIcon color={themeColor0.bgColor(1)} />
                                    </View>
                                </Pressable>
                            }

                            {ownershipReady && !ownsFile && <Pressable style={[styles.button, NewStyles.center, NewStyles.shadow, NewStyles.border8,]} onPress={() => {
                                if (user && userToken) {
                                    if (checkout.pending || checkout.loading || !checkout.ready) { resumePendingPayment(); return; }
                                    if (data?.need_subscription == 1 && user?.active_subscription == 0) {
                                        navigation.navigate('Subscription');
                                    } else if (data?.need_subscription == 1 && user?.active_subscription == 1) {
                                        walletPayment()
                                    } else if (data?.need_subscription == 0) {

                                        if (finalPrice == 0) {
                                            walletPayment()
                                        } else {
                                            if (checkout.ready && !checkout.loading) setPayModal(true)
                                        }
                                    }
                                } else {
                                    showModal()
                                }
                            }}>
                                {(!checkout.pending && finalPrice == 0 && data?.need_subscription == 0) && <Text style={[NewStyles.title4]}>{t("Get free")}</Text>}
                                {
                                    !checkout.pending && data?.need_subscription == 1 && <Text style={[NewStyles.title4]}>{(user && userToken && user?.active_subscription == 1) ? t("Get") : t("Buy subscription")}</Text>
                                }
                                {(checkout.pending || (finalPrice > 0 && data?.need_subscription == 0)) &&
                                    <View style={[NewStyles.row, { height: 45, gap: 5 }]}>
                                        <Text style={[NewStyles.title4]}>{t(checkout.pending ? 'Continue content payment' : 'Buy')}</Text>
                                        <View style={{ height: '50%', width: 2, backgroundColor: colors.surface, marginHorizontal: 5 }} />
                                        <View style={[NewStyles.row, { gap: 5 }]}>
                                            <View>
                                                {!checkout.pending && data?.discounted_price && <Text style={[NewStyles.discountText, NewStyles.text4, { fontSize: 12 }]}>{formatPrice(data?.price)}</Text>}
                                                <Text style={NewStyles.text4}>{formatPrice(checkout.pending?.amount_toman ?? finalPrice)}</Text>
                                            </View>
                                            <Text style={NewStyles.text4}>{t('currency unit')}</Text>
                                        </View>
                                    </View>}

                            </Pressable>}
                            {ownershipReady && !ownsFile && data?.need_subscription == 0 && (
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
                            {ownsFile &&
                                <Button
                                    customStyle={{ marginTop: 0 }}
                                    title={t("View File")}
                                    onPress={() => {
                                        if (data?.file_type == 2 || data?.file_type == 5) {
                                            navigation.navigate('PDFReader', { id: data?.id })
                                        }
                                        if (data?.file_type == 1) {
                                            navigation.navigate('MusicPlayer', { file: data })
                                        }
                                        if (data?.file_type == 6) {
                                            navigation.navigate('VideoPlayer', { file: data })
                                        }
                                        if (data?.file_type == 3 || data?.file_type == 4) {
                                            navigation.navigate('PictureAudio', { id: data?.id })
                                        }
                                    }}
                                />
                            }
                            {/* لینکش رو نذاشتم هنوز */}
                            {data?.is_shop == 1 && data?.is_album != 1 && <Button title={t("Get a printed copy")} customStyle={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: themeColor0.bgColor(1), marginTop: 0 }} onPress={() => {
                                Linking.openURL(data?.pay_link ? `${data?.pay_link}` : `${mainUri}/product/${fileId}`)
                            }} textStyle={{ color: themeMode === 'dark' ? colors.text : themeColor0.bgColor(1) }} />}
                            <View style={{ alignItems: langIsRTL(lang) ? 'flex-end' : 'flex-start' }}>
                                <Text style={[styles.sectiontitle, { color: colors.text, textAlign: langIsRTL(lang) ? 'right' : 'left', marginVertical: 10, fontFamily: langIsRTL(lang) ? 'VazirBold' : 'VazirThin' }]}>{t("About the book")}</Text>
                                <View style={{ borderWidth: StyleSheet.hairlineWidth, borderColor: themeColor0.bgColor(1), backgroundColor: colors.surface, width: '100%', padding: 10, borderRadius: 8 }}>
                                    <RichDescription value={data?.des ? data?.des : data?.description} style={NewStyles.text10} numberOfLines={3} lang={lang} />
                                    <TouchableOpacity style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 10 }} onPress={() => {
                                        navigation.navigate('FullDescription', { des: data?.des, description: data?.description, categoryName: data?.category?.title })
                                    }}>
                                        <Ionicons size={16} name='chevron-back' color={themeColor0.bgColor(1)} />
                                        <Text style={[NewStyles.text, { color: themeMode === 'dark' ? colors.text : colors.primaryText }]}>{t("Full description")}</Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                            <View style={{ alignItems: langIsRTL(lang) ? 'flex-end' : 'flex-start' }}>

                                <Text style={[styles.sectiontitle, { color: colors.text, textAlign: langIsRTL(lang) ? 'right' : 'left', marginTop: 20, marginBottom: 10, fontFamily: langIsRTL(lang) ? 'VazirBold' : 'VazirThin' }]}>{t("Book Description")}</Text>
                            </View>
                        </View>
                        <View style={[NewStyles.row, { marginBottom: 20, height: 90, paddingVertical: 20, backgroundColor: themeColor1.bgColor(0.2) }]} >
                            <View style={styles.seprator}>
                                <View style={{ alignItems: 'center' }}>
                                    <LinearBookIcon color={(data?.file_type == 2 || data?.file_type == 5) ? themeColor0.bgColor(1) : colors.textMuted} />
                                    <Text style={[styles.tinyText, { fontFamily: langIsRTL(lang) ? 'VazirBold' : 'VazirThin', color: (data?.file_type == 2 || data?.file_type == 5) ? colors.text : colors.textMuted, fontSize: 10 }]}>{(data?.file_type == 2 || data?.file_type == 5) ? t("{{num}} pages", { num: data?.page_num }) : '-'}</Text>
                                </View>
                            </View>
                            <View style={styles.seprator}>
                                <View style={{ alignItems: 'center' }}>
                                    <AdobIcon color={(data?.file_type == 2 || data?.file_type == 5) ? themeColor0.bgColor(1) : colors.textMuted} />
                                    <Text style={[styles.tinyText, { fontFamily: langIsRTL(lang) ? 'VazirBold' : 'VazirThin', color: (data?.file_type == 2 || data?.file_type == 5) ? colors.text : colors.textMuted, fontSize: 10 }]}>PDF</Text>
                                </View>
                            </View>
                            <View style={styles.seprator}>
                                <View style={{ alignItems: 'center' }}>
                                    <HappyFaceIcon color={(data?.file_type == 1 || data?.file_type == 4 || data?.file_type == 5) ? themeColor0.bgColor(1) : colors.textMuted} />
                                    <Text style={[styles.tinyText, { fontFamily: langIsRTL(lang) ? 'VazirBold' : 'VazirThin', color: (data?.file_type == 1 || data?.file_type == 4 || data?.file_type == 5) ? colors.text : colors.textMuted, fontSize: 10 }]}>{t("Audio file")}</Text>
                                </View>
                            </View>
                            <View style={styles.seprator}>
                                <View style={{ alignItems: 'center' }}>
                                    <VideoPictureIcon color={(data?.file_type == 3 || data?.file_type == 6 || data?.file_type == 4) ? themeColor0.bgColor(1) : colors.textMuted} />
                                    <Text style={[styles.tinyText, { fontFamily: langIsRTL(lang) ? 'VazirBold' : 'VazirThin', color: (data?.file_type == 3 || data?.file_type == 6 || data?.file_type == 4) ? colors.text : colors.textMuted, fontSize: 10 }]}>{t("Video")}</Text>
                                </View>
                            </View>
                            <View style={styles.seprator}>
                                <View style={{ alignItems: 'center' }}>
                                    <View style={{ alignItems: 'center' }}>
                                        <FolderCloudIcon color={data?.file_galleries_sum_file_size ? themeColor0.color : colors.textMuted} />
                                        <Text style={[styles.tinyText, { fontFamily: langIsRTL(lang) ? 'VazirBold' : 'VazirThin', color: data?.file_galleries_sum_file_size ? colors.text : colors.textMuted, fontSize: 10 }]}>{data?.file_galleries_sum_file_size ? `${formatBytes(data?.file_galleries_sum_file_size * 1024)}` : '-'}</Text>
                                    </View>
                                </View>
                            </View>
                            <TouchableOpacity style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }} onPress={() => {
                                navigation.navigate('MoreAboutFile', { data: data })
                            }} >
                                <MoreIcon color={themeColor0.bgColor(1)} />
                                <Text style={[styles.tinyText, { fontFamily: langIsRTL(lang) ? 'VazirBold' : 'VazirThin', color: colors.text }]}>{t("More")}</Text>
                            </TouchableOpacity>
                        </View>
                        <View style={{ paddingHorizontal: '5%' }}>
                            <View style={NewStyles.rowWrapper}>
                                <View style={{ alignItems: langIsRTL(lang) ? 'flex-end' : 'flex-start' }}>
                                    <Text style={[styles.sectiontitle, { color: colors.text, textAlign: langIsRTL(lang) ? 'right' : 'left', marginTop: 20, marginBottom: 10, fontFamily: langIsRTL(lang) ? 'VazirBold' : 'VazirThin' }]}>{t("Book rating")}</Text>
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
                                <View style={[NewStyles.rowWrapper, { paddingTop: 10, width: '45%', alignSelf: langIsRTL(lang) ? 'flex-end' : 'flex-start' }]}>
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
                                <View style={{ paddingVertical: 20 }}>
                                    <FlatList style={{ paddingVertical: 10 }} contentContainerStyle={{ gap: 5 }} showsHorizontalScrollIndicator={false} inverted={langIsRTL(lang)} horizontal={true} data={mood} renderItem={renderMoodItem} />
                                </View>
                                <TextInput onChangeText={(text) => { setemessage(text) }} multiline cursorColor={themeColor0.bgColor(1)} placeholderTextColor={colors.textSecondary} style={[{ backgroundColor: colors.inputBackground, borderColor: themeColor1.bgColor(1), borderRadius: 8, height: 150, width: '100%', borderWidth: StyleSheet.hairlineWidth, fontFamily: langIsRTL(lang) ? 'VazirBold' : 'VazirThin', textAlignVertical: 'top', padding: 10, marginBottom: 10, textAlign: langIsRTL(lang) ? 'right' : 'left', color: colors.text }, Platform.OS === 'web' && NewStyles.noZoomInput]} verticalAlign='top' placeholder={t('My opinion about this book...')} />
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
                                    <View style={{ flexDirection: 'row-reverse', marginTop: 10, alignItems: langIsRTL(lang) ? 'flex-start' : 'flex-end' }}>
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
                                                        <Text style={[styles.txtMood, { color: colors.text, fontFamily: langIsRTL(lang) ? 'VazirBold' : 'VazirThin', }]}>{t('Usefull')}</Text>
                                                    </View>
                                                }

                                                {myComment.weighty == 1 &&
                                                    <View style={styles.moodContainer}>
                                                        <Text style={[styles.txtMood, { color: colors.text, fontFamily: langIsRTL(lang) ? 'VazirBold' : 'VazirThin', }]}>{t('Fruitful')}</Text>
                                                    </View>
                                                }
                                                {myComment.attractive == 1 &&
                                                    <View style={styles.moodContainer}>
                                                        <Text style={[styles.txtMood, { color: colors.text, fontFamily: langIsRTL(lang) ? 'VazirBold' : 'VazirThin', }]}>{t('Fascinating')}</Text>
                                                    </View>
                                                }
                                                {myComment.informative == 1 &&
                                                    <View style={styles.moodContainer}>
                                                        <Text style={[styles.txtMood, { color: colors.text, fontFamily: langIsRTL(lang) ? 'VazirBold' : 'VazirThin', }]}>{t('Informative')}</Text>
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
                        navigation.navigate('MainLayout', { screen: 'MyLibrary', params: { screen: 'MyFiles' } })
                        setVisible(false)
                    }}
                    setVisible={setVisible}
                    textBtn={textBtn} />
            </View>
        </SafeAreaView>
    )
}

export default FileDetail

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