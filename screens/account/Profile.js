import { useAppTheme } from '../../context/ThemeProvider';
import { Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import React, { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import * as ImagePicker from 'expo-image-picker';
import { useDispatch, useSelector } from 'react-redux';
import { MaterialIcons, Ionicons } from '@expo/vector-icons';
import DatePicker from 'react-native-modern-datepicker';
import { useTranslation } from 'react-i18next';
import { Image } from 'expo-image';
import { imageUri, uri } from '../../services/URL';
import { fetchUser } from '../../slices/userSlice';
import { useNewStyles, deviceHeight } from '../../styles/NewStyles';
import { themeColor0, themeColor1, themeColor10, themeColor12, themeColor2, themeColor3, themeColor4, themeColor5, themeColor6 } from '../../theme/Color';
import CustomStatusBar from '../../components/CustomStatusBar';
import Button from '../../components/Button';
import { showToastOrAlert } from '../../helpers/Common';
import { ImageBackground } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';
import DatePickerModal from '../../components/DatePickerModal';

export default function Profile() {
    const jalaali = require('jalaali-js');

    const { t } = useTranslation();
    const { i18n } = useTranslation();
    const lang = i18n.resolvedLanguage ?? i18n.language ?? 'en';

    const NewStyles = useNewStyles(lang);
    const { colors } = useAppTheme();
    const styles = useMemo(() => makeLocalStyles(colors), [colors]);
    const dispatch = useDispatch();
    const userToken = useSelector(state => state?.auth?.token);
    const user = useSelector(state => state.user?.data);
    const [loading, setLoading] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [name, setName] = useState(user?.fname || '');
    const [lname, setLname] = useState(user?.lname || '');
    const [email, setEmail] = useState(user?.email || '');
    const [emailCode, setEmailCode] = useState('');
    const [pendingEmail, setPendingEmail] = useState(user?.pending_email || '');
    const [emailChangeLoading, setEmailChangeLoading] = useState(false);
    const isEmailLogin = !user?.phone && Boolean(user?.email_verified_at);
    const isPhoneVerified = Boolean(user?.phone && user?.phone_verified_at);

    useEffect(() => {
        setName(user?.fname || '');
        setLname(user?.lname || '');
        setEmail(user?.email || '');
        setPendingEmail(user?.pending_email || '');
        setBirthDate(user?.birth_jalali || '');
    }, [user?.id, user?.fname, user?.lname, user?.email, user?.pending_email, user?.birth_jalali]);
    const [birthDate, setBirthDate] = useState(user?.birth_jalali || '');
    const [datePickerModal, setDatePickerModal] = useState(false);
    const [gender, setGender] = useState(user?.gender || '');
    const [showCalender, setShowCalender] = useState(false)

    const requestEmailChange = async () => {
        const normalizedEmail = email.trim().toLowerCase();
        if (normalizedEmail && !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(normalizedEmail)) {
            showToastOrAlert(t('The email address you entered is not valid.'));
            return;
        }

        setEmailChangeLoading(true);
        try {
            const response = await axios.post(
                `${uri}/profile/email/request-change`,
                { email: normalizedEmail },
                { headers: { Accept: 'application/json', Authorization: `Bearer ${userToken}` } }
            );

            if (response.data?.email_removed) {
                setPendingEmail('');
                setEmail('');
                showToastOrAlert(t('Email address removed.'));
                dispatch(fetchUser(userToken));
            } else if (response.data?.requires_verification) {
                setPendingEmail(response.data.pending_email);
                setEmailCode('');
                showToastOrAlert(t('A verification code has been sent to the new email address.'));
                dispatch(fetchUser(userToken));
            } else {
                showToastOrAlert(t('This email address is already verified.'));
            }
        } catch (error) {
            showToastOrAlert(error.response?.data?.message || t('An unexpected error occurred!'));
        } finally {
            setEmailChangeLoading(false);
        }
    };

    const verifyEmailChange = async () => {
        if (!/^\\d{6}$/.test(emailCode)) {
            showToastOrAlert(t('Please enter the code correctly.'));
            return;
        }

        setEmailChangeLoading(true);
        try {
            await axios.post(
                `${uri}/profile/email/verify-change`,
                { code: emailCode },
                { headers: { Accept: 'application/json', Authorization: `Bearer ${userToken}` } }
            );
            setEmailCode('');
            setPendingEmail('');
            showToastOrAlert(t('Your email address has been verified.'));
            dispatch(fetchUser(userToken));
        } catch (error) {
            showToastOrAlert(error.response?.data?.message || t('The verification code is invalid or has expired.'));
        } finally {
            setEmailChangeLoading(false);
        }
    };

    const cancelEmailChange = async () => {
        setEmailChangeLoading(true);
        try {
            await axios.post(
                `${uri}/profile/email/cancel-change`,
                {},
                { headers: { Accept: 'application/json', Authorization: `Bearer ${userToken}` } }
            );
            setPendingEmail('');
            setEmailCode('');
            dispatch(fetchUser(userToken));
            showToastOrAlert(t('Pending email change cancelled.'));
        } catch (error) {
            showToastOrAlert(error.response?.data?.message || t('An unexpected error occurred!'));
        } finally {
            setEmailChangeLoading(false);
        }
    };

    const resendEmailChangeCode = async () => {
        setEmailChangeLoading(true);
        try {
            await axios.post(
                `${uri}/profile/email/resend-change-code`,
                {},
                { headers: { Accept: 'application/json', Authorization: `Bearer ${userToken}` } }
            );
            showToastOrAlert(t('A verification code has been sent to the new email address.'));
        } catch (error) {
            showToastOrAlert(error.response?.data?.message || t('An unexpected error occurred!'));
        } finally {
            setEmailChangeLoading(false);
        }
    };

    const upload = async () => {
        let result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            allowsEditing: true,
            aspect: [4, 4],
            quality: 0.5,
        });
        if (result.canceled) {
            return;
        }
        let formData = new FormData();
        let localUri = result.assets[0].uri;
        let filename = localUri.split('/').pop();
        let match = /\.(\w+)$/.exec(filename);
        let type = match ? `image/${match[1]}` : `image`;
        formData.append('file[]', { uri: localUri, name: filename, type });
        setLoading(true)
        await axios
            .post(`${uri}/upload`, formData, { headers: { 'Accept': 'application/json', 'Authorization': `Bearer ${userToken}`, 'Content-Type': 'multipart/form-data' }, })
            .then(response => {
                updateProfilePhotoPath(response.data)
            })
            .catch(error => {
                const message = error.response
                    ? error.response.status === 401
                        ? t('Unauthorized access!')
                        : t('An unexpected error occurred!')
                    : t('Network error!');
                showToastOrAlert(message);
                setLoading(false)
            })
    }

    const updateProfilePhotoPath = async (profilePhotoPath) => {
        try {
            const response = await axios.post(`${uri}/updateProfilePhotoPath`, { profilePhotoPath: profilePhotoPath }, { headers: { 'Accept': 'application/json', 'Authorization': `Bearer ${userToken}` } })
            if (response.status === 200) {
                const message = t('Your changes have been applied.');
                showToastOrAlert(message);
                dispatch(fetchUser(userToken));
            }
        } catch (error) {
            const message = error.response
                ? error.response.status === 401
                    ? t('Unauthorized access!')
                    : t('An unexpected error occurred!')
                : t('Network error!');
            showToastOrAlert(message);
        } finally {
            dispatch(fetchUser(userToken));
            setLoading(false);
            setRefreshing(false);
        }
    }

    const removeProfilePhotoPath = async () => {
        setLoading(true);
        try {
            const response = await axios.get(`${uri}/removeProfilePhotoPath`, { headers: { 'Accept': 'application/json', 'Authorization': `Bearer ${userToken}` } })
            if (response.status === 200) {
                const message = t('Your changes have been applied.')
                showToastOrAlert(message);
                dispatch(fetchUser(userToken));
            }
        } catch (error) {
            const message = error.response
                ? error.response.status === 401
                    ? t('Unauthorized access!')
                    : t('An unexpected error occurred!')
                : t('Network error!');
            showToastOrAlert(message);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }

    const changeInformation = async () => {
        setLoading(true);
        try {
            const response = await axios.post(`${uri}/changeInformation`, { fname: name, lname: lname, birthDate: birthDate }, { headers: { 'Accept': 'application/json', 'Authorization': `Bearer ${userToken}` } })
            if (response.status === 200) {
                const message = t('Your changes have been applied.')
                showToastOrAlert(message);
            }
        } catch (error) {
            const message = error.response
                ? error.response.status === 401
                    ? t('Unauthorized access!')
                    : t('An unexpected error occurred!')
                : t('Network error!');
            showToastOrAlert(message);
        } finally {
            dispatch(fetchUser(userToken));
            setLoading(false);
            setRefreshing(false);
        }
    }

    return (
        <SafeAreaView edges={{ top: 'off', bottom: 'maximum' }} style={NewStyles.container}>
            <CustomStatusBar />
            {/* <ScrollView  refreshControl={<RefreshControl colors={[themeColor0.bgColor(1)]} progressBackgroundColor={colors.background} refreshing={refreshing} onRefresh={() => { dispatch(fetchUser(userToken)) }} />}> */}
            <KeyboardAwareScrollView keyboardShouldPersistTaps="always" showsVerticalScrollIndicator={false} refreshControl={<RefreshControl colors={[themeColor0.bgColor(1)]} progressBackgroundColor={colors.background} refreshing={refreshing} onRefresh={() => { dispatch(fetchUser(userToken)) }} />}>

                <ImageBackground style={[styles.imageBackground, NewStyles.center]} blurRadius={5} source={{ uri: `${imageUri}/${user?.profile_photo_path}` }} contentFit="cover" transition={1000}>
                    <Pressable onPress={() => { upload() }}>
                        {user?.profile_photo_path ? (<Image style={[styles.profileImage, NewStyles.border100]} source={{ uri: `${imageUri}/${user?.profile_photo_path}`, }} contentFit="cover" transition={1000} />) : (<View style={[styles.profileImage, NewStyles.border100, NewStyles.center]}><Text style={[styles.profileImageThumbnail]}>{user?.fname?.[0]}</Text></View>)}
                        {user?.profile_photo_path && <Pressable style={{ position: 'absolute' }} onPress={() => { removeProfilePhotoPath() }}>
                            <Ionicons name="close-circle-sharp" size={30} color={themeColor6.bgColor(1)} />
                        </Pressable>}
                        {!user?.profile_photo_path && <View style={{ position: 'absolute' }} >
                            <Ionicons name="add-circle" size={30} color={themeColor0.bgColor(1)} />
                        </View>}
                    </Pressable>
                </ImageBackground>
                <View style={styles.wrapper}>
                    {user?.phone ? (
                        <View style={{ gap: 4 }}>
                            <Text style={NewStyles.text}>{t('You have entered with mobile number {{phone}}.', { phone: user.phone })}</Text>
                            {isPhoneVerified && <Text style={NewStyles.text10}>{t('Verified sign-in phone number cannot be changed.')}</Text>}
                        </View>
                    ) : (
                        <Text style={NewStyles.text}>{t('You are signed in with your email address.')}</Text>
                    )}
                    <Text style={NewStyles.text}>{t('Name')} <Text style={NewStyles.text6}>*</Text></Text>
                    <TextInput style={[NewStyles.textInput, NewStyles.text, NewStyles.border10, NewStyles.shadow, Platform.OS === 'web' && NewStyles.noZoomInput]} keyboardType='default' placeholderTextColor={themeColor3.bgColor(0.5)} placeholder={`${t('Name')}`} value={name} onChangeText={(text) => setName(text)} />
                    <Text style={NewStyles.text}>{t('Last Name')} <Text style={NewStyles.text6}>*</Text></Text>
                    <TextInput style={[NewStyles.textInput, NewStyles.text, NewStyles.border10, NewStyles.shadow, Platform.OS === 'web' && NewStyles.noZoomInput]} keyboardType='default' placeholderTextColor={themeColor3.bgColor(0.5)} placeholder={`${t('Last Name')}`} value={lname} onChangeText={(text) => setLname(text)} />
                    <Text style={NewStyles.text}>{t('Email')}</Text>
                    <TextInput
                        style={[NewStyles.textInput, NewStyles.text, NewStyles.border10, NewStyles.shadow, Platform.OS === 'web' && NewStyles.noZoomInput]}
                        keyboardType="email-address"
                        autoCapitalize="none"
                        autoCorrect={false}
                        placeholderTextColor={themeColor3.bgColor(0.5)}
                        placeholder={t('Email Address')}
                        value={email}
                        onChangeText={setEmail}
                        editable={!isEmailLogin && !pendingEmail}
                    />
                    {isEmailLogin ? (
                        <Text style={NewStyles.text10}>{t('Verified sign-in email address cannot be changed.')}</Text>
                    ) : user?.email_verified_at ? (
                        <Text style={NewStyles.text10}>{t('Verified email address')}</Text>
                    ) : user?.email ? (
                        <Text style={NewStyles.text10}>{t('Email address not verified')}</Text>
                    ) : (
                        <Text style={NewStyles.text10}>{t('Email is optional for phone accounts.')}</Text>
                    )}
                    {!isEmailLogin && (pendingEmail ? (
                        <View style={{ gap: 8 }}>
                            <Text style={NewStyles.text10}>{t('Verify new email address: {{email}}', { email: pendingEmail })}</Text>
                            <TextInput
                                style={[NewStyles.textInput, NewStyles.text, NewStyles.border10, NewStyles.shadow, Platform.OS === 'web' && NewStyles.noZoomInput]}
                                keyboardType="number-pad"
                                maxLength={6}
                                placeholder={t('Six-digit verification code')}
                                value={emailCode}
                                onChangeText={value => setEmailCode(value.replace(/\\D/g, '').slice(0, 6))}
                            />
                            <Button title={t('Verify email')} loading={emailChangeLoading} onPress={verifyEmailChange} />
                            <Pressable onPress={resendEmailChangeCode} disabled={emailChangeLoading}>
                                <Text style={[NewStyles.text10, { textAlign: 'center' }]}>{t('Resend Code')}</Text>
                            </Pressable>
                            <Pressable onPress={cancelEmailChange} disabled={emailChangeLoading}>
                                <Text style={[NewStyles.text10, { textAlign: 'center' }]}>{t('Cancel email change')}</Text>
                            </Pressable>
                        </View>
                    ) : (
                        <Button
                            title={email.trim() ? t('Change Email') : t('Remove Email')}
                            loading={emailChangeLoading}
                            onPress={requestEmailChange}
                        />
                    ))}
                    {user?.apple_check != 1 && <Text style={NewStyles.text}>{t('Date Of Birth')}</Text>}
                    {user?.apple_check != 1 && <Pressable style={[NewStyles.textInput, NewStyles.border10, NewStyles.center, { alignItems: 'flex-end' }, NewStyles.shadow]} onPress={() => {
                        setDatePickerModal(true)
                    }}>
                        <Text style={[NewStyles.text, !birthDate && { color: themeColor3.bgColor(0.5) }]}>{birthDate ? birthDate : t('Date Of Birth')}</Text>
                    </Pressable>}
                    <Button title={`${t('Change Information')}`} loading={loading} onPress={() => {
                        if (name && lname) {

                            changeInformation()
                        } else {
                            showToastOrAlert(t('First and last name are required.'))
                        }
                    }} />
                </View>
            </KeyboardAwareScrollView>
            {/* </ScrollView> */}
            {/* <View> */}
                <DatePickerModal birthDate={birthDate} setBirthDate={setBirthDate} setDatePickerModal={setDatePickerModal} datePickerModal={datePickerModal} />
            {/* </View> */}
        </SafeAreaView>
    )
}

const makeLocalStyles = (colors) => StyleSheet.create({
    imageBackground: {
        width: '100%',
        height: deviceHeight * 0.25,
        backgroundColor: themeColor1.bgColor(0.1)
    },
    profileImage: {
        height: 100,
        width: 100,
        backgroundColor: themeColor1.bgColor(0.5),
    },
    inputSearchStyle: {
        fontSize: 14,
        fontFamily: 'VazirLight',
        textAlign: 'right',
        color: themeColor0.bgColor(1),
        paddingHorizontal: 10,
        height: 50,
        borderWidth: 0,
        // backgroundColor: themeColor4.bgColor(0.1),
        borderRadius: 8,
    },
    itemContainerStyle: {
        backgroundColor: themeColor4.bgColor(0.1),
        borderRadius: 8,
        margin: 2,
        borderCurve: 'continuous',
        // overflow: 'hidden',
    },
    textStyle: {
        fontSize: 14,
        fontFamily: 'VazirLight',
        textAlign: 'right',
        color: themeColor0.bgColor(1), 
    },
    containerStyle: {
        borderRadius: 8,
        margin: 0,
        padding: 0,
        borderCurve: 'continuous',
        // overflow: 'hidden',
        borderColor: colors.background,
        backgroundColor: colors.background
    },
    profileImageThumbnail: {
        fontFamily: 'VazirBold',
        fontSize: 40,
        textAlign: 'center',
        textAlignVertical: 'center',
        fontWeight: 'bold',
        textTransform: 'uppercase',
        color: colors.onPrimary,
    },
    wrapper: {
        paddingHorizontal: '5%',
        gap: 10,
        paddingVertical: 20
    }
})