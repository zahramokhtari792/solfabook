import { useAppTheme } from '../../context/ThemeProvider';
import { View, Text, Modal, StyleSheet, TextInput, Platform, ToastAndroid, Pressable, Linking, Keyboard, KeyboardAvoidingView, ScrollView } from 'react-native';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CodeField, Cursor, useBlurOnFulfill, useClearByFocusCell } from 'react-native-confirmation-code-field';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useDispatch, useSelector } from 'react-redux';

import { mainUri, uri } from '../../services/URL';
import { emptyUser, fetchUser } from '../../slices/userSlice';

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
    const [email, setEmail] = useState('');
    const [emailCode, setEmailCode] = useState(false);
    const [emailPasswordLogin, setEmailPasswordLogin] = useState(false);
    const [emailPassword, setEmailPassword] = useState('');
    const [phone, setPhone] = useState('');
    const [value, setValue] = useState('');
    const [password, setPassword] = useState('');
    const [code, setCode] = useState(false);
    const [error, setError] = useState('');
    const [deviceInfo, setDeviceInfo] = useState('');
    const device = useSelector(state => state.auth?.deviceInfo)
    // console.log("device:", device);
    
    const ref = useBlurOnFulfill({ value, cellCount: 6 });
    const [cellProps, getCellOnLayoutHandler] = useClearByFocusCell({
        value,
        setValue,
    });

    // Keep a long press for the native copy/paste menu without clearing digits.
    const pressStart = useRef(0);
    const codeInputProps = {
        ...cellProps,
        onPressIn: () => {
            pressStart.current = Date.now();
            if (Platform.OS === 'android' && ref.current?.isFocused() && !Keyboard.isVisible()) {
                ref.current.blur();
                requestAnimationFrame(() => ref.current?.focus());
            }
        },
        onPressOut: event => {
            if (Date.now() - pressStart.current < 500) cellProps.onPressOut?.(event);
        },
        caretHidden: false,
        contextMenuHidden: false,
    };

    // The OTP input is mounted only after the verification request succeeds.
    // Focus it after the modal has laid out so the keyboard is ready immediately.
    useEffect(() => {
        if (!loginModal || (!code && !emailCode) || loginWithPassword || emailPasswordLogin) {
            return undefined;
        }

        const focusTimeout = setTimeout(() => {
            ref.current?.focus?.();
        }, 250);

        return () => clearTimeout(focusTimeout);
    }, [loginModal, code, emailCode, loginWithPassword, emailPasswordLogin, ref]);


    const completeAuthentication = async data => {
        const userToken = String(data?.token || '');
        if (!userToken) throw new Error('Authentication token was not returned.');
        await AsyncStorage.setItem('userId', String(data?.userId ?? ''));
        await AsyncStorage.setItem('userToken', userToken);
        dispatch(emptyUser());
        dispatch(setToken(userToken));
        dispatch(fetchUser(userToken));
        setEmail('');
        setEmailCode(false);
        setEmailPasswordLogin(false);
        setEmailPassword('');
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

    const sendEmailCode = async () => {
        const normalizedEmail = email.trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
            setError(t('Please enter a valid email address.'));
            return;
        }

        setLoading(true);
        setError('');
        try {
            await emailRequest('send-code', { email: normalizedEmail });
            setEmail(normalizedEmail);
            setEmailCode(true);
            setEmailPasswordLogin(false);
            setValue('');
        } catch (requestError) {
            setError(
                requestError?.response?.data?.message ||
                requestError?.response?.data?.errors?.email?.[0] ||
                t('Failed to send verification code.')
            );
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
            const result = await emailRequest('verify-code', { email: email.trim().toLowerCase(), code: value });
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
        setValue('');
        try {
            await emailRequest('send-code', { email: email.trim().toLowerCase() });
        } catch (requestError) {
            setError(requestError?.response?.data?.message || t('Failed to send verification code.'));
        } finally {
            setLoading(false);
        }
    };

    const emailPasswordVerification = async () => {
        const normalizedEmail = email.trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
            setError(t('Please enter a valid email address.'));
            return;
        }
        if (!emailPassword) {
            setError(t('Please enter your password.'));
            return;
        }

        setLoading(true);
        setError('');
        try {
            const result = await emailRequest('login', {
                email: normalizedEmail,
                password: emailPassword,
            });
            await completeAuthentication(result);
        } catch (requestError) {
            setError(requestError?.response?.data?.message || t('The entered password is not correct!'));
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
                dispatch(emptyUser());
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
                dispatch(emptyUser());
                dispatch(setToken(userToken));
                dispatch(fetchUser(userToken));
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
        <Modal
            animationType="fade"
            transparent
            visible={loginModal}
            onRequestClose={hideModal}
            statusBarTranslucent
        >
            <KeyboardAvoidingView
                behavior="padding"
                keyboardVerticalOffset={0}
                style={styles.keyboardContainer}
            >
                <View style={styles.container}>
                    <View style={styles.modalView}>
                        <View style={[styles.header, { flexDirection: langIsRTL(lang) ? 'row-reverse' : 'row' }]}>
                            <View style={styles.headerSpacer} />
                            <Text style={[NewStyles.title10, styles.headerTitle]}>
                                {t('Login | Register')}
                            </Text>
                            <Pressable
                                accessibilityRole="button"
                                accessibilityLabel={t('Close')}
                                hitSlop={10}
                                style={styles.closeButton}
                                onPress={hideModal}
                            >
                                <Ionicons name="close-outline" size={24} color={colors.text} />
                            </Pressable>
                        </View>

                        <View style={[styles.methodSwitch, { flexDirection: langIsRTL(lang) ? 'row-reverse' : 'row' }]}>
                            <Pressable
                                accessibilityRole="tab"
                                accessibilityState={{ selected: authMethod === 'phone' }}
                                style={[styles.methodOption, authMethod === 'phone' && styles.methodOptionActive]}
                                onPress={() => {
                                    setAuthMethod('phone');
                                    setError('');
                                    setCode(false);
                                    setLoginWithPassword(false);
                                    setEmailCode(false);
                                    setEmailPasswordLogin(false);
                                    setEmailPassword('');
                                    setValue('');
                                }}
                            >
                                <Text style={[styles.methodText, authMethod === 'phone' && styles.methodTextActive]}>
                                    {t('Phone Number')}
                                </Text>
                            </Pressable>
                            <Pressable
                                accessibilityRole="tab"
                                accessibilityState={{ selected: authMethod === 'email' }}
                                style={[styles.methodOption, authMethod === 'email' && styles.methodOptionActive]}
                                onPress={() => {
                                    setAuthMethod('email');
                                    setError('');
                                    setCode(false);
                                    setLoginWithPassword(false);
                                    setEmailCode(false);
                                    setEmailPasswordLogin(false);
                                    setEmailPassword('');
                                    setValue('');
                                }}
                            >
                                <Text style={[styles.methodText, authMethod === 'email' && styles.methodTextActive]}>
                                    {t('Email')}
                                </Text>
                            </Pressable>
                        </View>

                        <ScrollView
                            style={styles.formScroll}
                            contentContainerStyle={styles.formContent}
                            keyboardShouldPersistTaps="handled"
                            showsVerticalScrollIndicator={false}
                        >
                            {authMethod === 'email' ? (
                                emailCode ? (
                                    <View style={styles.form}>
                                        <Text style={[NewStyles.text10, styles.formDescription]}>
                                            {t('A verification code has been sent to {{email}}.', { email })}
                                        </Text>
                                        <CodeField
                                            ref={ref}
                                            {...codeInputProps}
                                            value={value}
                                            onChangeText={setValue}
                                            cellCount={6}
                                            rootStyle={styles.codeFieldRoot}
                                            textInputStyle={styles.hiddenCodeInput}
                                            autoFocus
                                            keyboardType="number-pad"
                                            textContentType="oneTimeCode"
                                            renderCell={({ index, symbol, isFocused }) => (
                                                <Text
                                                    key={index}
                                                    pointerEvents="none"
                                                    style={[styles.cell, NewStyles.border10]}
                                                    onLayout={getCellOnLayoutHandler(index)}
                                                >
                                                    {symbol || (isFocused ? <Cursor /> : null)}
                                                </Text>
                                            )}
                                        />
                                        {error ? <Text style={[NewStyles.text6, styles.errorText]}>{error}</Text> : null}
                                        <Button
                                            title={t('Verify email')}
                                            loading={loading}
                                            onPress={verifyEmailCode}
                                            customStyle={styles.primaryButton}
                                        />
                                        <Pressable style={styles.secondaryAction} onPress={resendEmailCode} disabled={loading}>
                                            <Text style={styles.secondaryActionText}>{t('Resend Code')}</Text>
                                        </Pressable>
                                        <Pressable
                                            style={styles.secondaryAction}
                                            onPress={() => {
                                                setEmailCode(false);
                                                setValue('');
                                                setError('');
                                            }}
                                        >
                                            <Text style={styles.secondaryActionText}>{t('Change Email Address')}</Text>
                                        </Pressable>
                                    </View>
                                ) : emailPasswordLogin ? (
                                    <View style={styles.form}>
                                        <Text style={[NewStyles.text10, styles.formDescription]}>
                                            {t('Please enter your password.')}
                                        </Text>
                                        <TextInput
                                            style={[styles.input, NewStyles.text, { textAlign: langIsRTL(lang) ? 'right' : 'left' }]}
                                            secureTextEntry
                                            autoCapitalize="none"
                                            autoComplete="current-password"
                                            textContentType="password"
                                            maxLength={72}
                                            placeholderTextColor={colors.textMuted}
                                            placeholder={t('Password')}
                                            value={emailPassword}
                                            onChangeText={setEmailPassword}
                                        />
                                        {error ? <Text style={[NewStyles.text6, styles.errorText]}>{error}</Text> : null}
                                        <Button
                                            title={t('Sign In')}
                                            loading={loading}
                                            onPress={emailPasswordVerification}
                                            customStyle={styles.primaryButton}
                                        />
                                        <View style={[styles.inlineActions, { flexDirection: langIsRTL(lang) ? 'row-reverse' : 'row' }]}>
                                            <Pressable onPress={() => {
                                                setEmailPasswordLogin(false);
                                                setEmailPassword('');
                                                setError('');
                                            }}>
                                                <Text style={styles.secondaryActionText}>{t('Back')}</Text>
                                            </Pressable>
                                            <Pressable onPress={sendEmailCode} disabled={loading}>
                                                <Text style={styles.secondaryActionText}>{t('Login With Code')}</Text>
                                            </Pressable>
                                        </View>
                                    </View>
                                ) : (
                                    <View style={styles.form}>
                                        <Text style={[NewStyles.text10, styles.formDescription]}>
                                            {t('Enter your email address to register or sign in with a one-time code.')}
                                        </Text>
                                        <TextInput
                                            style={[styles.input, NewStyles.text, { textAlign: 'left' }]}
                                            keyboardType="email-address"
                                            autoCapitalize="none"
                                            autoCorrect={false}
                                            autoComplete="email"
                                            textContentType="emailAddress"
                                            placeholderTextColor={colors.textMuted}
                                            placeholder={t('Email Address')}
                                            value={email}
                                            onChangeText={text => {
                                                setEmail(text);
                                                setError('');
                                            }}
                                        />
                                        <Text style={[NewStyles.text10, styles.termsText]}>
                                            {t('Your submission indicates your agreement to our terms of service and privacy policy.')}
                                        </Text>
                                        <View style={[styles.termsLinks, { flexDirection: langIsRTL(lang) ? 'row-reverse' : 'row' }]}>
                                            <TouchableOpacity onPress={() => Linking.openURL(mainUri + '/terms')}>
                                                <Text style={[NewStyles.text10, styles.termsLink]}>{t('Terms & Conditions')}</Text>
                                            </TouchableOpacity>
                                            <Text style={NewStyles.text10}>{t('&')}</Text>
                                            <TouchableOpacity onPress={() => Linking.openURL(mainUri + '/privacies')}>
                                                <Text style={[NewStyles.text10, styles.termsLink]}>{t('privacy policy')}</Text>
                                            </TouchableOpacity>
                                        </View>
                                        {error ? <Text style={[NewStyles.text6, styles.errorText]}>{error}</Text> : null}
                                        <Button
                                            title={t('Send code')}
                                            loading={loading}
                                            onPress={sendEmailCode}
                                            customStyle={styles.primaryButton}
                                        />
                                        <Pressable
                                            style={styles.secondaryAction}
                                            onPress={() => {
                                                setEmailPasswordLogin(true);
                                                setEmailPassword('');
                                                setError('');
                                            }}
                                        >
                                            <Text style={styles.secondaryActionText}>{t('Login With Password')}</Text>
                                        </Pressable>
                                    </View>
                                )
                            ) : !code ? (
                                <View style={styles.form}>
                                    <Text style={[NewStyles.text10, styles.formDescription]}>
                                        {t('Please enter your phone number. A verification code will be sent to your phone number.')}
                                    </Text>
                                    <TextInput
                                        style={[styles.input, NewStyles.text, { textAlign: langIsRTL(lang) ? 'right' : 'left' }]}
                                        keyboardType="number-pad"
                                        placeholderTextColor={colors.textMuted}
                                        maxLength={11}
                                        placeholder={t('Phone Number')}
                                        value={phone}
                                        onChangeText={setPhone}
                                        onTouchStart={() => setError('')}
                                    />
                                    <Text style={[NewStyles.text10, styles.termsText]}>
                                        {t('Your submission indicates your agreement to our terms of service and privacy policy.')}
                                    </Text>
                                    <View style={[styles.termsLinks, { flexDirection: langIsRTL(lang) ? 'row-reverse' : 'row' }]}>
                                        <TouchableOpacity onPress={() => Linking.openURL(mainUri + '/terms')}>
                                            <Text style={[NewStyles.text10, styles.termsLink]}>{t('Terms & Conditions')}</Text>
                                        </TouchableOpacity>
                                        <Text style={NewStyles.text10}>{t('&')}</Text>
                                        <TouchableOpacity onPress={() => Linking.openURL(mainUri + '/privacies')}>
                                            <Text style={[NewStyles.text10, styles.termsLink]}>{t('privacy policy')}</Text>
                                        </TouchableOpacity>
                                    </View>
                                    {error ? <Text style={[NewStyles.text6, styles.errorText]}>{error}</Text> : null}
                                    <Button
                                        title={t('Send code')}
                                        loading={loading}
                                        onPress={() => {
                                            if (validatePhone()) {
                                                setLoading(true);
                                                sendVerificationCode();
                                            } else {
                                                setError(t('The mobile number you entered is not valid.'));
                                            }
                                        }}
                                        customStyle={styles.primaryButton}
                                    />
                                    <Pressable
                                        style={styles.secondaryAction}
                                        onPress={() => {
                                            if (validatePhone()) {
                                                setCode(true);
                                                setLoginWithPassword(true);
                                            } else {
                                                setError(t('The mobile number you entered is not valid.'));
                                            }
                                        }}
                                    >
                                        <Text style={styles.secondaryActionText}>{t('Login With Password')}</Text>
                                    </Pressable>
                                </View>
                            ) : loginWithPassword ? (
                                <View style={styles.form}>
                                    <Text style={[NewStyles.text10, styles.formDescription]}>
                                        {t('Please enter your password.')}
                                    </Text>
                                    <TextInput
                                        style={[styles.input, NewStyles.text, { textAlign: langIsRTL(lang) ? 'right' : 'left' }]}
                                        keyboardType="default"
                                        secureTextEntry
                                        maxLength={18}
                                        placeholderTextColor={colors.textMuted}
                                        placeholder={t('Password')}
                                        value={password}
                                        onChangeText={setPassword}
                                    />
                                    {error ? <Text style={[NewStyles.text6, styles.errorText]}>{error}</Text> : null}
                                    <Button
                                        title={t('Submit')}
                                        loading={loading}
                                        onPress={() => {
                                            if (password) {
                                                setLoading(true);
                                                passwordVerification();
                                            } else {
                                                showToastOrAlert(t('Please enter your password.'));
                                            }
                                        }}
                                        customStyle={styles.primaryButton}
                                    />
                                    <View style={[styles.inlineActions, { flexDirection: langIsRTL(lang) ? 'row-reverse' : 'row' }]}>
                                        <Pressable onPress={() => {
                                            setError('');
                                            setValue('');
                                            setPhone('');
                                            setCode(false);
                                            setLoginWithPassword(false);
                                            setPassword('');
                                        }}>
                                            <Text style={styles.secondaryActionText}>{t('Change Phone Number')}</Text>
                                        </Pressable>
                                        <Pressable onPress={() => {
                                            if (validatePhone()) {
                                                setLoading(true);
                                                setLoginWithPassword(false);
                                                sendVerificationCode();
                                            } else {
                                                setError(t('The mobile number you entered is not valid.'));
                                            }
                                        }}>
                                            <Text style={styles.secondaryActionText}>{t('Login With Code')}</Text>
                                        </Pressable>
                                    </View>
                                </View>
                            ) : (
                                <View style={styles.form}>
                                    <Text style={[NewStyles.text10, styles.formDescription]}>
                                        {t('A verification code has been sent to {{phone}}.', { phone })}
                                    </Text>
                                    <CodeField
                                        ref={ref}
                                        {...codeInputProps}
                                        value={value}
                                        onChangeText={setValue}
                                        cellCount={6}
                                        rootStyle={styles.codeFieldRoot}
                                        textInputStyle={styles.hiddenCodeInput}
                                        autoFocus
                                        keyboardType="number-pad"
                                        textContentType="oneTimeCode"
                                        autoComplete={Platform.select({ android: 'sms-otp', default: 'one-time-code' })}
                                        renderCell={({ index, symbol, isFocused }) => (
                                            <Text
                                                key={index}
                                                pointerEvents="none"
                                                style={[styles.cell, NewStyles.border10, { fontFamily: langIsRTL(lang) ? 'VazirBold' : 'VazirThin' }]}
                                                onLayout={getCellOnLayoutHandler(index)}
                                            >
                                                {symbol || (isFocused ? <Cursor /> : null)}
                                            </Text>
                                        )}
                                    />
                                    {error ? <Text style={[NewStyles.text6, styles.errorText]}>{error}</Text> : null}
                                    <Button
                                        title={t('Submit')}
                                        loading={loading}
                                        onPress={() => {
                                            if (value?.length === 6) {
                                                setLoading(true);
                                                codeVerification();
                                            } else {
                                                setError(t('Please enter the code correctly.'));
                                            }
                                        }}
                                        customStyle={styles.primaryButton}
                                    />
                                    <Text style={[NewStyles.text3, styles.resendPrompt]}>
                                        {t("Didn't you receive a verification code?")}
                                    </Text>
                                    <View style={[styles.inlineActions, { flexDirection: langIsRTL(lang) ? 'row-reverse' : 'row' }]}>
                                        <Pressable onPress={() => {
                                            setError('');
                                            setValue('');
                                            setPhone('');
                                            setCode(false);
                                        }}>
                                            <Text style={styles.secondaryActionText}>{t('Change Phone Number')}</Text>
                                        </Pressable>
                                        <Pressable onPress={() => {
                                            setLoading(true);
                                            setValue('');
                                            sendVerificationCode();
                                        }}>
                                            <Text style={styles.secondaryActionText}>{t('Resend Code')}</Text>
                                        </Pressable>
                                    </View>
                                </View>
                            )}
                        </ScrollView>
                    </View>
                </View>
            </KeyboardAvoidingView>
        </Modal>
    )

}

const makeLocalStyles = (colors) => StyleSheet.create({
    keyboardContainer: {
        flex: 1,
    },
    container: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 20,
        paddingVertical: 24,
        backgroundColor: colors.overlay,
    },
    modalView: {
        width: '100%',
        maxWidth: 440,
        maxHeight: '90%',
        paddingHorizontal: 20,
        paddingTop: 18,
        paddingBottom: 16,
        alignItems: 'stretch',
        justifyContent: 'flex-start',
        backgroundColor: colors.surface,
        borderRadius: 18,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.border,
        overflow: 'hidden',
    },
    header: {
        minHeight: 38,
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 18,
    },
    headerSpacer: {
        width: 38,
        height: 38,
    },
    headerTitle: {
        flex: 1,
        textAlign: 'center',
        fontSize: 17,
    },
    closeButton: {
        width: 38,
        height: 38,
        alignItems: 'center',
        justifyContent: 'center',
    },
    methodSwitch: {
        width: '100%',
        padding: 4,
        marginBottom: 20,
        borderRadius: 12,
        backgroundColor: colors.background,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.border,
    },
    methodOption: {
        flex: 1,
        minHeight: 42,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 8,
        borderRadius: 9,
    },
    methodOptionActive: {
        backgroundColor: colors.primary,
        shadowColor: colors.shadow,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.16,
        shadowRadius: 3,
        elevation: 2,
    },
    methodText: {
        color: colors.textMuted,
        fontSize: 14,
        fontFamily: 'VazirBold',
        textAlign: 'center',
    },
    methodTextActive: {
        color: colors.onPrimary,
    },
    formScroll: {
        width: '100%',
        flexShrink: 1,
    },
    formContent: {
        flexGrow: 1,
        paddingBottom: 4,
    },
    form: {
        width: '100%',
        alignItems: 'stretch',
    },
    formDescription: {
        marginBottom: 14,
        lineHeight: 23,
        textAlign: 'center',
    },
    input: {
        width: '100%',
        minHeight: 54,
        paddingHorizontal: 16,
        paddingVertical: 10,
        marginBottom: 12,
        borderRadius: 12,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.border,
        backgroundColor: colors.inputBackground,
        color: colors.text,
        fontSize: 14,
    },
    termsText: {
        marginTop: 2,
        marginBottom: 8,
        lineHeight: 22,
    },
    termsLinks: {
        alignItems: 'center',
        justifyContent: 'center',
        flexWrap: 'wrap',
        columnGap: 6,
        rowGap: 4,
        marginBottom: 8,
    },
    termsLink: {
        color: colors.primary,
    },
    errorText: {
        marginTop: 2,
        marginBottom: 8,
        textAlign: 'center',
        lineHeight: 21,
    },
    primaryButton: {
        width: '100%',
        minHeight: 52,
        marginTop: 8,
        marginBottom: 8,
        alignSelf: 'stretch',
    },
    secondaryAction: {
        minHeight: 40,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 8,
        paddingVertical: 8,
    },
    secondaryActionText: {
        color: colors.primary,
        fontSize: 14,
        fontFamily: 'VazirBold',
        textAlign: 'center',
    },
    inlineActions: {
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        columnGap: 18,
        rowGap: 12,
        marginTop: 8,
    },
    resendPrompt: {
        marginTop: 4,
        textAlign: 'center',
    },
    codeFieldRoot: {
        width: '100%',
        height: 52,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 12,
    },
    hiddenCodeInput: {
        // CodeField 8 uses absoluteFillObject, which RN 0.88 no longer exports.
        ...StyleSheet.absoluteFill,
        opacity: 0.02,
        zIndex: 10,
        elevation: 10,
    },
    cell: {
        width: 40,
        height: 42,
        marginHorizontal: 3,
        backgroundColor: colors.inputBackground,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.border,
        fontSize: 18,
        color: colors.text,
        textAlign: 'center',
        lineHeight: 42,
        overflow: 'hidden',
    },
});
