import { useAppTheme } from '../../context/ThemeProvider';
import { View, Text, Modal, StyleSheet, TouchableWithoutFeedback, TextInput, Platform, ToastAndroid, Pressable, Linking, KeyboardAvoidingView } from 'react-native';
import React, { useEffect, useMemo, useState } from 'react';
import { CodeField, Cursor, useBlurOnFulfill, useClearByFocusCell, } from 'react-native-confirmation-code-field';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useDispatch, useSelector } from 'react-redux';

import { mainUri, uri } from '../../services/URL';
import { fetchUser } from '../../slices/userSlice';

import { themeColor0, themeColor1, themeColor10, themeColor3, themeColor4, themeColor5 } from '../../theme/Color';
import Button from '../../components/Button';
import TransparentButton from '../../components/TransparentButton';
import { setToken } from '../../slices/authSlice';
import { useTranslation } from 'react-i18next';
import { useNewStyles, langIsRTL } from '../../styles/NewStyles';
import { Ionicons } from '@expo/vector-icons';
import { handleError, showToastOrAlert } from '../../helpers/Common';
import { useLoginModal } from '../../context/LoginProvider';
import { TouchableOpacity } from 'react-native';
export default function LoginModal() {
    const { loginModal, hideModal, } = useLoginModal();
    const { t } = useTranslation();
    const dispatch = useDispatch();
    const { i18n } = useTranslation();
    const lang = i18n.resolvedLanguage ?? i18n.language ?? 'en';
    const NewStyles = useNewStyles(lang);
    const { colors } = useAppTheme();
    const styles = useMemo(() => makeLocalStyles(colors), [colors]);
    const [loading, setLoading] = useState(false);
    const [loginWithPassword, setLoginWithPassword] = useState(false);
    const [authMethod, setAuthMethod] = useState('phone');
    const [emailMode, setEmailMode] = useState('login');
    const [email, setEmail] = useState('');
    const [emailCode, setEmailCode] = useState(false);
    const [emailPassword, setEmailPassword] = useState('');
    const [emailPasswordConfirmation, setEmailPasswordConfirmation] = useState('');
    const [phone, setPhone] = useState('');
    const [value, setValue] = useState('');
    const [password, setPassword] = useState('');
    const [code, setCode] = useState(false);
    const [error, setError] = useState('');
    const [deviceInfo, setDeviceInfo] = useState('');
    const device = useSelector(state => state.auth?.deviceInfo)
    // console.log("device:", device);
    
    const ref = useBlurOnFulfill({ value, cellCount: 6 });
    const [props, getCellOnLayoutHandler] = useClearByFocusCell({
        value,
        setValue,
    });

    // The OTP input is mounted only after the verification request succeeds.
    // Focus it after the modal has laid out so the keyboard is ready immediately.
    useEffect(() => {
        if (!loginModal || !code || loginWithPassword) {
            return undefined;
        }

        const focusTimeout = setTimeout(() => {
            ref.current?.focus?.();
        }, 250);

        return () => clearTimeout(focusTimeout);
    }, [loginModal, code, loginWithPassword, ref]);


    const completeAuthentication = async data => {
        const userToken = String(data?.token || '');
        if (!userToken) throw new Error('Authentication token was not returned.');
        await AsyncStorage.setItem('userId', String(data?.userId ?? ''));
        await AsyncStorage.setItem('userToken', userToken);
        dispatch(setToken(userToken));
        dispatch(fetchUser(userToken));
        setEmail('');
        setEmailCode(false);
        setEmailPassword('');
        setEmailPasswordConfirmation('');
        setValue('');
        setError('');
        hideModal();
    };

    const emailRequest = async (endpoint, payload) => {
        const response = await axios.post(`${uri}/email/${endpoint}`, payload, {
            headers: { Accept: 'application/json' },
        });
        return response.data;
    };

    const handleEmailSubmit = async () => {
        const normalizedEmail = email.trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
            setError(t('The email address you entered is not valid.'));
            return;
        }
        if (!emailPassword) {
            setError(t('Please enter your password.'));
            return;
        }
        if (emailMode === 'register' && emailPassword.length < 8) {
            setError(t('Password must be at least 8 characters.'));
            return;
        }
        if (emailMode === 'register' && emailPassword !== emailPasswordConfirmation) {
            setError(t('Password and repeat password do not match.'));
            return;
        }
        setLoading(true);
        setError('');
        try {
            const result = await emailRequest(
                emailMode === 'register' ? 'register' : 'login',
                emailMode === 'register'
                    ? { email: normalizedEmail, password: emailPassword, password_confirmation: emailPasswordConfirmation }
                    : { email: normalizedEmail, password: emailPassword }
            );
            if (result?.requires_verification) {
                setEmail(normalizedEmail);
                setEmailCode(true);
                setValue('');
            } else {
                await completeAuthentication(result);
            }
        } catch (requestError) {
            setError(requestError?.response?.data?.message || t('Unable to authenticate. Please try again.'));
        } finally {
            setLoading(false);
        }
    };

    const verifyEmailCode = async () => {
        if (!/^\d{6}$/.test(value)) {
            setError(t('Please enter the code correctly.'));
            return;
        }
        setLoading(true);
        setError('');
        try {
            const result = await emailRequest('verify', { email: email.trim().toLowerCase(), code: value });
            await completeAuthentication(result);
        } catch (requestError) {
            setValue('');
            setError(requestError?.response?.data?.message || t('The entered code is not correct!'));
        } finally {
            setLoading(false);
        }
    };

    const resendEmailCode = async () => {
        setLoading(true);
        setError('');
        try {
            await emailRequest('resend-code', { email: email.trim().toLowerCase() });
        } catch (requestError) {
            setError(requestError?.response?.data?.message || t('Failed to send verification email.'));
        } finally {
            setLoading(false);
        }
    };

    const validatePhone = () => {
        if (phone.match(/^09\d{9}$/)) {
            return true;
        } else {
            return false;
        }
    };



    const sendVerificationCode = async () => {
        try {
            const response = await axios.post(`${uri}/sendVerificationCode`, { phone: phone, device: device })
            if (response?.data?.success == 'success') {
                setCode(true);
                setError('');
            } else if (response?.data?.error == 'error') {
                setError(`${t('Failed to send code. Please make sure the phone number you entered is correct.')}`)
            }
        } catch (error) {
            handleError(error)
        } finally {
            setLoading(false);
        }
    };

    const codeVerification = async () => {
        try {
            const response = await axios.post(`${uri}/codeVerification`, { phone: phone, code: value, device: device })
            if (response?.data?.success == 'success') {
                const userId = JSON.stringify(response?.data?.userId);
                const userToken = response?.data?.token?.replace('"', "");
                await AsyncStorage.setItem('userId', userId);
                await AsyncStorage.setItem('userToken', userToken);
                dispatch(setToken(userToken));
                dispatch(fetchUser(userToken));
                setPhone('');
                setValue('');
                setCode(false);
                setError('');
                hideModal()
            } else if (response?.data?.error == 'error') {
                setValue('');
                setError(`${t('The entered code is not correct!')}`)
            }
        } catch (error) {
            handleError(error)
        } finally {
            setLoading(false);
        }
    };

    const passwordVerification = async () => {
        try {
            const response = await axios.post(`${uri}/passwordVerification`, { phone: phone, password: password, device: device })
            if (response?.data?.success == 'success') {
                const userId = JSON.stringify(response?.data?.userId);
                const userToken = response?.data?.token?.replace('"', "");
                await AsyncStorage.setItem('userId', userId);
                await AsyncStorage.setItem('userToken', userToken);
                dispatch(fetchUser(userToken));
                dispatch(setToken(userToken));
                setPhone('');
                setValue('');
                setCode(false);
                setError('');
                hideModal()
            } else if (response?.data?.error == 'error') {
                setValue('');
                setError(`${t('The entered password is not correct!')}`)
            }
        } catch (error) {
            console.log(error);
            
            handleError(error)
        } finally {
            setLoading(false);
        }
    };


    return (
        <Modal animationType='fade' style={{}} transparent={true} visible={loginModal} onRequestClose={() => { hideModal() }}>
            <KeyboardAvoidingView behavior={Platform.OS == "ios" ? 'height' : 'height'} keyboardVerticalOffset={0} style={{ flex: 1 }}>
                <View style={[styles.container, NewStyles.center]}>
                    <View style={[styles.modalView, NewStyles.border10, authMethod === 'email' && { height: 'auto', minHeight: emailCode ? 420 : emailMode === 'register' ? 560 : 480, paddingVertical: 22 }]}>
                        <View style={[NewStyles.rowWrapper]}>
                            <View style={{ flex: 1, alignItems: 'flex-end' }}>
                                <Pressable style={{ padding: 5, }} onPress={() => { hideModal() }}>
                                    <Ionicons name='close-outline' size={20} color={colors.text} />
                                </Pressable>
                            </View>
                            <Text style={NewStyles.title10}> {t('Login | Register')} </Text>
                            <View style={{ flex: 1 }} />
                        </View>
                        <View style={[NewStyles.row, { width: '100%', justifyContent: 'center', marginBottom: 12, gap: 8 }]}>
                            <TransparentButton title={t('Phone Number')} onPress={() => { setAuthMethod('phone'); setError(''); setCode(false); setEmailCode(false); }} />
                            <TransparentButton title={t('Email')} onPress={() => { setAuthMethod('email'); setError(''); setCode(false); setEmailCode(false); }} />
                        </View>
                        {authMethod === 'email' ? (
                            <View style={[styles.wrapper, { width: '100%' }]}>
                                {emailCode ? (
                                    <>
                                        <Text style={NewStyles.text10}>{t('A verification code has been sent to {{email}}.', { email })}</Text>
                                        <CodeField ref={ref} {...props} value={value} onChangeText={setValue} cellCount={6} rootStyle={{ width: '100%', height: 48, alignSelf: 'center' }} textInputStyle={{ opacity: 0.02, zIndex: 10, elevation: 10 }} autoFocus keyboardType="number-pad" textContentType="oneTimeCode" renderCell={({ index, symbol, isFocused }) => <Text key={index} style={[styles.cell, NewStyles.border10]} onLayout={getCellOnLayoutHandler(index)}>{symbol || (isFocused ? <Cursor /> : null)}</Text>} />
                                        {error ? <Text style={NewStyles.text6}>{error}</Text> : null}
                                        <Button title={t('Verify email')} loading={loading} onPress={verifyEmailCode} />
                                        <TransparentButton title={t('Resend Code')} onPress={resendEmailCode} />
                                        <TransparentButton title={t('Change Email Address')} onPress={() => { setEmailCode(false); setValue(''); setError(''); }} />
                                    </>
                                ) : (
                                    <>
                                        <TextInput style={[NewStyles.textInput, { backgroundColor: themeColor3.bgColor(0.2) }, NewStyles.text, NewStyles.border10, Platform.OS === 'web' && NewStyles.noZoomInput]} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress" placeholderTextColor={colors.textMuted} placeholder={t('Email Address')} value={email} onChangeText={setEmail} />
                                        <TextInput style={[NewStyles.textInput, { backgroundColor: themeColor3.bgColor(0.2) }, NewStyles.text, NewStyles.border10, Platform.OS === 'web' && NewStyles.noZoomInput]} secureTextEntry autoCapitalize="none" autoComplete={emailMode === 'register' ? 'new-password' : 'current-password'} placeholderTextColor={colors.textMuted} placeholder={t('Password')} value={emailPassword} onChangeText={setEmailPassword} />
                                        {emailMode === 'register' ? <TextInput style={[NewStyles.textInput, { backgroundColor: themeColor3.bgColor(0.2) }, NewStyles.text, NewStyles.border10, Platform.OS === 'web' && NewStyles.noZoomInput]} secureTextEntry placeholderTextColor={colors.textMuted} placeholder={t('Confirm Password')} value={emailPasswordConfirmation} onChangeText={setEmailPasswordConfirmation} /> : null}
                                        {error ? <Text style={NewStyles.text6}>{error}</Text> : null}
                                        <Button title={emailMode === 'register' ? t('Sign Up') : t('Sign In')} loading={loading} onPress={handleEmailSubmit} />
                                        <TransparentButton title={emailMode === 'register' ? t('Already have an account? Sign In') : t('Create a new account')} onPress={() => { setEmailMode(emailMode === 'register' ? 'login' : 'register'); setError(''); setEmailPassword(''); setEmailPasswordConfirmation(''); }} />
                                    </>
                                )}
                            </View>
                        ) : !code ?
                            <View style={styles.wrapper}>
                                <Text style={NewStyles.text10}> {t('Please enter your phone number. A verification code will be sent to your phone number.')} </Text>
                                <TextInput style={[NewStyles.textInput, { backgroundColor: themeColor3.bgColor(0.2) }, NewStyles.text, NewStyles.border10, Platform.OS==='web' && NewStyles.noZoomInput]} keyboardType='number-pad' placeholderTextColor={colors.textMuted} maxLength={11} placeholder={`${t('Phone Number')}`} value={phone} onChangeText={(text) => setPhone(text)} onTouchStart={() => { setError('') }} />
                                <Text style={NewStyles.text10}> {t('Your submission indicates your agreement to our terms of service and privacy policy.')} </Text>
                                <View style={[NewStyles.row, { alignSelf: 'center' }]}>
                                    <TouchableOpacity onPress={() => {
                                        Linking.openURL(`${mainUri}/terms`)
                                    }}><Text style={[NewStyles.text10, { color: themeColor0.bgColor(1) }]}> {t('Terms & Conditions')} </Text></TouchableOpacity>
                                    <Text style={NewStyles.text10}> {t('&')} </Text>
                                    <TouchableOpacity onPress={() => {
                                        Linking.openURL(`${mainUri}/privacies`)
                                    }}>
                                        <Text style={[NewStyles.text10, { color: themeColor0.bgColor(1) }]}> {t('privacy policy')} </Text>
                                    </TouchableOpacity>
                                </View>
                                {error && <Text style={NewStyles.text6}>{error}</Text>}
                                <Button title={`${t('Send code')}`} loading={loading} onPress={() => { if (validatePhone()) { setLoading(true); sendVerificationCode(); } else { setError(`${t('The mobile number you entered is not valid.')}`) } }} />
                                <TransparentButton title={`${t('Login With Password')}`} onPress={() => { if (validatePhone()) { setCode(true); setLoginWithPassword(true) } else { setError(`${t('The mobile number you entered is not valid.')}`) } }} />
                            </View>
                            :
                            loginWithPassword ?
                                <View style={[styles.wrapper, { width: '95%' }]}>
                                    <Text style={[NewStyles.text10, { marginBottom: 10 }]}> {t('Please enter your password.')} </Text>
                                    <TextInput style={[NewStyles.textInput, { backgroundColor: themeColor3.bgColor(0.2) }, NewStyles.text1, NewStyles.border10, Platform.OS==='web' && NewStyles.noZoomInput]} keyboardType='default' key={loginModal ? 'password-open' : 'password-closed'} placeholderTextColor={colors.textMuted} secureTextEntry maxLength={18} placeholder={`${t('Password')}`} value={password} onChangeText={(text) => setPassword(text)} />
                                    {error && <Text style={NewStyles.text6}>{error}</Text>}
                                    <Button title={`${t('Submit')}`} loading={loading} onPress={() => { if (password) { setLoading(true); passwordVerification(); } else { showToastOrAlert('رمز عبور خود را وارد کنید.') } }} />
                                    <View style={NewStyles.center}>
                                        <Text style={NewStyles.text3}> {t("Forgot your password?")} </Text>
                                        <View style={NewStyles.rowWrapper}>
                                            <TransparentButton title={`${t('Change Phone Number')}`} onPress={() => { setError(''); setValue(''); setPhone(''); setCode(false); setLoginWithPassword(false); setPassword('') }} />
                                            <Text style={NewStyles.text3}>  {t('or')}  </Text>
                                            <TransparentButton title={`${t('Login With Code')}`} onPress={() => { if (validatePhone()) { setLoading(true); setLoginWithPassword(false); sendVerificationCode(); } else { setError(`${t('The mobile number you entered is not valid.')}`) } }} />
                                        </View>
                                    </View>
                                </View>
                                :
                                <View style={[styles.wrapper, { width: '100%' }]}>
                                    <Text style={NewStyles.text10}>{t('A verification code has been sent to {{phone}}.', { phone })}</Text>
                                    <CodeField
                                        ref={ref}
                                        {...props}
                                        value={value}
                                        onChangeText={(text) => { setValue(text); }}
                                        cellCount={6}
                                        rootStyle={{ width: '100%', height: 48, alignSelf: 'center' }}
                                        textInputStyle={{ opacity: 0.02, zIndex: 10, elevation: 10 }}
                                        autoFocus
                                        onPressIn={() => ref.current?.focus?.()}
                                        caretHidden={false}
                                        keyboardType="number-pad"
                                        textContentType="oneTimeCode"
                                        autoComplete={Platform.select({ android: 'sms-otp', default: 'one-time-code' })}
                                        renderCell={({ index, symbol, isFocused }) => (
                                            <Text
                                                key={index}
                                                pointerEvents="none"
                                                style={[styles.cell, NewStyles.border10, { fontFamily: langIsRTL(lang) ? 'VazirBold' : 'VazirThin' }]}
                                                onLayout={getCellOnLayoutHandler(index)}>
                                                {symbol || (isFocused ? <Cursor /> : null)}
                                            </Text>
                                        )}
                                    />
                                    {error && <Text style={NewStyles.text6}>{error}</Text>}
                                    <Button title={`${t('Submit')}`} loading={loading} onPress={() => { if (value?.length === 6) { setLoading(true); codeVerification(); } else { setError(`${t('Please enter the code correctly.')}`) } }} />
                                    <View style={NewStyles.center}>
                                        <Text style={NewStyles.text3}> {t("Didn't you receive a verification code?")} </Text>
                                        <View style={NewStyles.rowWrapper}>
                                            <TransparentButton title={`${t('Change Phone Number')}`} onPress={() => { setError(''); setValue(''); setPhone(''); setCode(false); }} />
                                            <Text style={NewStyles.text10}>  {t('or')}  </Text>
                                            <TransparentButton title={`${t('Resend Code')}`} onPress={() => { setLoading(true); setValue(''); sendVerificationCode(); }} />
                                        </View>
                                    </View>
                                </View>}
                    </View>
                </View>
            </KeyboardAvoidingView>
        </Modal>
    )
}

const makeLocalStyles = (colors) => StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: themeColor1.bgColor(0.8),
    },
    modalView: {
        height: '40%',
        minHeight: 400,
        width: '85%',
        padding: 15,
        alignItems: 'center',
        justifyContent: 'space-around',
        backgroundColor: colors.surface,
    },
    wrapper: {
        // flex: 1,
        // justifyContent: 'space-between'
    },
    cell: {
        width: 40,
        height: 40,
        backgroundColor: themeColor3.bgColor(0.2),
        fontSize: 20,
        color: colors.textMuted,
        textAlign: 'center',
        lineHeight: 40,
    },
});