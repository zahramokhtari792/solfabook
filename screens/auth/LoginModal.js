import { useAppTheme } from '../../context/ThemeProvider';
import { View, Text, Modal, StyleSheet, TextInput, Platform, Pressable, Linking, KeyboardAvoidingView, TouchableOpacity } from 'react-native';
import React, { useEffect, useMemo, useState } from 'react';
import { CodeField, Cursor, useBlurOnFulfill, useClearByFocusCell } from 'react-native-confirmation-code-field';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useDispatch, useSelector } from 'react-redux';

import { mainUri, uri } from '../../services/URL';
import { fetchUser } from '../../slices/userSlice';
import { themeColor0, themeColor1, themeColor3 } from '../../theme/Color';
import Button from '../../components/Button';
import TransparentButton from '../../components/TransparentButton';
import { setToken } from '../../slices/authSlice';
import { useTranslation } from 'react-i18next';
import { useNewStyles, langIsRTL } from '../../styles/NewStyles';
import { Ionicons } from '@expo/vector-icons';
import { handleError } from '../../helpers/Common';
import { useLoginModal } from '../../context/LoginProvider';

export default function LoginModal() {
    const { loginModal, hideModal } = useLoginModal();
    const { t, i18n } = useTranslation();
    const dispatch = useDispatch();
    const lang = i18n.resolvedLanguage ?? i18n.language ?? 'en';
    const NewStyles = useNewStyles(lang);
    const { colors } = useAppTheme();
    const styles = useMemo(() => makeLocalStyles(colors), [colors]);
    const device = useSelector(state => state.auth?.deviceInfo);

    const [identifierType, setIdentifierType] = useState('phone');
    const [identifier, setIdentifier] = useState('');
    const [value, setValue] = useState('');
    const [password, setPassword] = useState('');
    const [screen, setScreen] = useState('identifier');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const codeRef = useBlurOnFulfill({ value, cellCount: 6 });
    const [codeProps, getCellOnLayoutHandler] = useClearByFocusCell({ value, setValue });

    useEffect(() => {
        if (!loginModal || screen !== 'code') return undefined;
        const timer = setTimeout(() => codeRef.current?.focus?.(), 250);
        return () => clearTimeout(timer);
    }, [loginModal, screen, codeRef]);

    const validIdentifier = () => identifierType === 'phone'
        ? /^09\d{9}$/.test(identifier.trim())
        : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier.trim());

    const persistLogin = async response => {
        const userToken = response?.data?.token?.replaceAll('"', '');
        if (!userToken || !response?.data?.userId) {
            throw new Error('Authentication response is incomplete.');
        }
        await AsyncStorage.setItem('userId', JSON.stringify(response.data.userId));
        await AsyncStorage.setItem('userToken', userToken);
        dispatch(setToken(userToken));
        dispatch(fetchUser(userToken));
        setIdentifier('');
        setValue('');
        setPassword('');
        setScreen('identifier');
        setError('');
        hideModal();
    };

    const sendCode = async () => {
        if (!validIdentifier()) {
            setError(t(identifierType === 'phone' ? 'The mobile number you entered is not valid.' : 'Please enter a valid email address.'));
            return;
        }
        setLoading(true);
        setError('');
        try {
            if (identifierType === 'phone') {
                const response = await axios.post(`${uri}/sendVerificationCode`, { phone: identifier.trim(), device });
                if (response?.data?.success !== 'success') throw new Error(t('Failed to send verification code.'));
            } else {
                await axios.post(`${uri}/email/send-code`, { email: identifier.trim().toLowerCase(), device });
            }
            setValue('');
            setScreen('code');
        } catch (requestError) {
            const message = requestError?.response?.data?.message || requestError?.response?.data?.errors?.email?.[0] || requestError?.message;
            setError(message || t('An error occurred. Please try again later.'));
        } finally {
            setLoading(false);
        }
    };

    const verifyCode = async () => {
        if (value.length !== 6) {
            setError(t('Please enter the code correctly.'));
            return;
        }
        setLoading(true);
        setError('');
        try {
            const endpoint = identifierType === 'phone' ? '/codeVerification' : '/email/verify-code';
            const payload = identifierType === 'phone'
                ? { phone: identifier.trim(), code: value, device }
                : { email: identifier.trim().toLowerCase(), code: value, device };
            const response = await axios.post(`${uri}${endpoint}`, payload);
            if (response?.data?.success !== 'success') throw new Error(t('The entered code is not correct!'));
            await persistLogin(response);
        } catch (requestError) {
            const message = requestError?.response?.data?.message || requestError?.message;
            setValue('');
            setError(message || t('The entered code is not correct!'));
        } finally {
            setLoading(false);
        }
    };

    const verifyPassword = async () => {
        if (!password) {
            setError(t('Please enter your password.'));
            return;
        }
        if (!validIdentifier()) {
            setError(t(identifierType === 'phone' ? 'The mobile number you entered is not valid.' : 'Please enter a valid email address.'));
            return;
        }
        setLoading(true);
        setError('');
        try {
            const endpoint = identifierType === 'phone' ? '/passwordVerification' : '/email/login';
            const payload = identifierType === 'phone'
                ? { phone: identifier.trim(), password, device }
                : { email: identifier.trim().toLowerCase(), password, device };
            const response = await axios.post(`${uri}${endpoint}`, payload);
            if (response?.data?.success !== 'success') throw new Error(t('The entered password is not correct!'));
            await persistLogin(response);
        } catch (requestError) {
            const message = requestError?.response?.data?.message || requestError?.message;
            setError(message || t('The entered password is not correct!'));
        } finally {
            setLoading(false);
        }
    };

    const resetToIdentifier = (nextType = identifierType) => {
        setIdentifierType(nextType);
        setIdentifier('');
        setValue('');
        setPassword('');
        setScreen('identifier');
        setError('');
    };

    const label = identifierType === 'phone' ? t('Phone Number') : t('Email Address');
    const destination = identifierType === 'phone' ? t('phone') : t('email');

    return (
        <Modal animationType="fade" transparent visible={loginModal} onRequestClose={hideModal}>
            <KeyboardAvoidingView behavior="height" keyboardVerticalOffset={0} style={{ flex: 1 }}>
                <View style={[styles.container, NewStyles.center]}>
                    <View style={[styles.modalView, NewStyles.border10]}>
                        <View style={NewStyles.rowWrapper}>
                            <View style={{ flex: 1, alignItems: 'flex-end' }}>
                                <Pressable style={{ padding: 5 }} onPress={hideModal}>
                                    <Ionicons name="close-outline" size={20} color={colors.text} />
                                </Pressable>
                            </View>
                            <Text style={NewStyles.title10}>{t('Login | Register')}</Text>
                            <View style={{ flex: 1 }} />
                        </View>

                        {screen === 'identifier' && (
                            <View style={styles.wrapper}>
                                <View style={[NewStyles.row, styles.methodSwitch]}>
                                    <TouchableOpacity
                                        onPress={() => resetToIdentifier('phone')}
                                        style={[styles.methodButton, identifierType === 'phone' && styles.methodButtonActive]}>
                                        <Text style={[NewStyles.text10, identifierType === 'phone' && styles.methodTextActive]}>{t('Phone Number')}</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        onPress={() => resetToIdentifier('email')}
                                        style={[styles.methodButton, identifierType === 'email' && styles.methodButtonActive]}>
                                        <Text style={[NewStyles.text10, identifierType === 'email' && styles.methodTextActive]}>{t('Email Address')}</Text>
                                    </TouchableOpacity>
                                </View>
                                <Text style={NewStyles.text10}>
                                    {t(identifierType === 'phone'
                                        ? 'Enter your phone number to register or sign in with a one-time code.'
                                        : 'Enter your email address to register or sign in with a one-time code.')}
                                </Text>
                                <TextInput
                                    style={[NewStyles.textInput, { backgroundColor: themeColor3.bgColor(0.2) }, NewStyles.text, NewStyles.border10, Platform.OS === 'web' && NewStyles.noZoomInput]}
                                    keyboardType={identifierType === 'phone' ? 'number-pad' : 'email-address'}
                                    autoCapitalize="none"
                                    autoCorrect={false}
                                    maxLength={identifierType === 'phone' ? 11 : 255}
                                    placeholder={label}
                                    placeholderTextColor={colors.textMuted}
                                    value={identifier}
                                    onChangeText={text => { setIdentifier(text); setError(''); }}
                                />
                                <Text style={NewStyles.text10}>{t('Your submission indicates your agreement to our terms of service and privacy policy.')}</Text>
                                <View style={[NewStyles.row, { alignSelf: 'center' }]}>
                                    <TouchableOpacity onPress={() => Linking.openURL(`${mainUri}/terms`)}>
                                        <Text style={[NewStyles.text10, { color: themeColor0.bgColor(1) }]}>{t('Terms & Conditions')}</Text>
                                    </TouchableOpacity>
                                    <Text style={NewStyles.text10}> {t('&')} </Text>
                                    <TouchableOpacity onPress={() => Linking.openURL(`${mainUri}/privacies`)}>
                                        <Text style={[NewStyles.text10, { color: themeColor0.bgColor(1) }]}>{t('Privacy Policy')}</Text>
                                    </TouchableOpacity>
                                </View>
                                {error ? <Text style={NewStyles.text6}>{error}</Text> : null}
                                <Button title={t('Send code')} loading={loading} onPress={sendCode} />
                                <TransparentButton title={t('Login With Password')} onPress={() => {
                                    if (!validIdentifier()) {
                                        setError(t(identifierType === 'phone' ? 'The mobile number you entered is not valid.' : 'Please enter a valid email address.'));
                                        return;
                                    }
                                    setError('');
                                    setScreen('password');
                                }} />
                            </View>
                        )}

                        {screen === 'password' && (
                            <View style={[styles.wrapper, { width: '95%' }]}>
                                <Text style={[NewStyles.text10, { marginBottom: 10 }]}>{t('Please enter your password.')}</Text>
                                <TextInput
                                    style={[NewStyles.textInput, { backgroundColor: themeColor3.bgColor(0.2) }, NewStyles.text1, NewStyles.border10, Platform.OS === 'web' && NewStyles.noZoomInput]}
                                    keyboardType="default"
                                    secureTextEntry
                                    maxLength={72}
                                    placeholder={t('Password')}
                                    placeholderTextColor={colors.textMuted}
                                    value={password}
                                    onChangeText={setPassword}
                                />
                                {error ? <Text style={NewStyles.text6}>{error}</Text> : null}
                                <Button title={t('Submit')} loading={loading} onPress={verifyPassword} />
                                <View style={NewStyles.center}>
                                    <View style={NewStyles.rowWrapper}>
                                        <TransparentButton title={t('Back')} onPress={() => { setScreen('identifier'); setPassword(''); setError(''); }} />
                                        <TransparentButton title={t('Login With Code')} onPress={sendCode} />
                                    </View>
                                </View>
                            </View>
                        )}

                        {screen === 'code' && (
                            <View style={[styles.wrapper, { width: '100%' }]}>
                                <Text style={NewStyles.text10}>
                                    {t('A verification code has been sent to {{destination}}.', { destination: identifier })}
                                </Text>
                                <CodeField
                                    ref={codeRef}
                                    {...codeProps}
                                    value={value}
                                    onChangeText={setValue}
                                    cellCount={6}
                                    rootStyle={{ width: '100%', height: 48, alignSelf: 'center' }}
                                    textInputStyle={{ opacity: 0.02, zIndex: 10, elevation: 10 }}
                                    autoFocus
                                    onPressIn={() => codeRef.current?.focus?.()}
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
                                {error ? <Text style={NewStyles.text6}>{error}</Text> : null}
                                <Button title={t('Submit')} loading={loading} onPress={verifyCode} />
                                <View style={NewStyles.center}>
                                    <Text style={NewStyles.text3}>{t("Didn't you receive a verification code?")}</Text>
                                    <View style={NewStyles.rowWrapper}>
                                        <TransparentButton title={t('Back')} onPress={() => resetToIdentifier()} />
                                        <TransparentButton title={t('Resend Code')} onPress={() => { setValue(''); sendCode(); }} />
                                    </View>
                                </View>
                            </View>
                        )}
                    </View>
                </View>
            </KeyboardAvoidingView>
        </Modal>
    );
}

const makeLocalStyles = colors => StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: themeColor1.bgColor(0.8),
    },
    modalView: {
        minHeight: 400,
        width: '85%',
        padding: 15,
        alignItems: 'center',
        justifyContent: 'space-around',
        backgroundColor: colors.surface,
    },
    wrapper: {},
    methodSwitch: {
        width: '100%',
        padding: 4,
        borderRadius: 10,
        backgroundColor: themeColor3.bgColor(0.12),
        marginBottom: 12,
    },
    methodButton: {
        flex: 1,
        minHeight: 38,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 8,
        paddingHorizontal: 8,
    },
    methodButtonActive: {
        backgroundColor: colors.surface,
        elevation: 1,
    },
    methodTextActive: {
        color: colors.primary,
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
