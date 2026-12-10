import React, { useRef, useState } from 'react';
import {
    KeyboardAvoidingView,
    ScrollView,
    Text,
    TextInput,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import axios from 'axios';

import { uri } from '../../services/URL';
import { fetchUser } from '../../slices/userSlice';
import { useNewStyles, langIsRTL } from '../../styles/NewStyles';
import { useAppTheme } from '../../context/ThemeProvider';
import { StatusBar } from 'expo-status-bar';
import Button from '../../components/Button';

export default function CompleteProfile() {
    const { t, i18n } = useTranslation();
    const lang = i18n.resolvedLanguage ?? i18n.language ?? 'fa';
    const NewStyles = useNewStyles(lang);
    const { colors, isDark } = useAppTheme();
    const dispatch = useDispatch();
    const token = useSelector(state => state.auth?.token);
    const [firstName, setFirstName] = useState('');
    const [lastName, setLastName] = useState('');
    const lastNameRef = useRef(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const submit = async () => {
        const fname = firstName.trim().replace(/\s+/g, ' ');
        const lname = lastName.trim().replace(/\s+/g, ' ');
        if (fname.length < 2 || lname.length < 2) {
            setError(t('First and last name are required.'));
            return;
        }

        setLoading(true);
        setError('');
        try {
            await axios.post(uri + '/completeProfile', { fname, lname }, {
                headers: {
                    Accept: 'application/json',
                    Authorization: 'Bearer ' + token,
                },
            });
            await dispatch(fetchUser(token)).unwrap();
        } catch (requestError) {
            setError(
                requestError?.response?.status === 422
                    ? t('First and last name are required.')
                    : requestError?.response?.data?.message || t('An unexpected error occurred!')
            );
        } finally {
            setLoading(false);
        }
    };

    return (
        <SafeAreaView edges={{ top: 'maximum', bottom: 'maximum' }} style={[NewStyles.container, { backgroundColor: colors.background }]}>
            <StatusBar style={isDark ? 'light' : 'dark'} />
            <KeyboardAvoidingView
                style={{ flex: 1 }}
                behavior="padding"
            >
                <ScrollView
                    contentContainerStyle={{
                        flexGrow: 1,
                        justifyContent: 'center',
                        paddingHorizontal: 24,
                        paddingVertical: 32,
                    }}
                    keyboardShouldPersistTaps="handled"
                >
                    <View style={{ width: '100%', maxWidth: 480, alignSelf: 'center', gap: 16 }}>
                        <Text style={[NewStyles.title, { color: colors.text, textAlign: langIsRTL(lang) ? 'right' : 'left' }]}>
                            {t('Complete your profile')}
                        </Text>
                        <Text style={[NewStyles.text, { color: colors.text, textAlign: langIsRTL(lang) ? 'right' : 'left', lineHeight: 26 }]}>
                            {t('Enter your first and last name to continue using SolfaBook.')}
                        </Text>

                        <View style={{ gap: 8 }}>
                            <Text style={[NewStyles.text, { color: colors.text, textAlign: langIsRTL(lang) ? 'right' : 'left' }]}>
                                {t('First Name')}
                            </Text>
                            <TextInput
                                value={firstName}
                                onChangeText={value => {
                                    setFirstName(value);
                                    if (error) setError('');
                                }}
                                placeholder={t('First Name')}
                                placeholderTextColor={colors.secondaryText ?? colors.text}
                                autoCapitalize="words"
                                autoCorrect={false}
                                autoComplete="given-name"
                                maxLength={100}
                                returnKeyType="next"
                                onSubmitEditing={() => lastNameRef.current?.focus()}
                                editable={!loading}
                                style={[
                                    NewStyles.textInput,
                                    NewStyles.text,
                                    NewStyles.border10,
                                    NewStyles.shadow,
                                    {
                                        color: colors.text,
                                        textAlign: langIsRTL(lang) ? 'right' : 'left',
                                        borderColor: colors.border,
                                    },
                                ]}
                            />
                        </View>

                        <View style={{ gap: 8 }}>
                            <Text style={[NewStyles.text, { color: colors.text, textAlign: langIsRTL(lang) ? 'right' : 'left' }]}>
                                {t('Last Name')}
                            </Text>
                            <TextInput
                                ref={lastNameRef}
                                value={lastName}
                                onChangeText={value => {
                                    setLastName(value);
                                    if (error) setError('');
                                }}
                                placeholder={t('Last Name')}
                                placeholderTextColor={colors.secondaryText ?? colors.text}
                                autoCapitalize="words"
                                autoCorrect={false}
                                autoComplete="family-name"
                                maxLength={100}
                                returnKeyType="done"
                                onSubmitEditing={submit}
                                editable={!loading}
                                style={[
                                    NewStyles.textInput,
                                    NewStyles.text,
                                    NewStyles.border10,
                                    NewStyles.shadow,
                                    {
                                        color: colors.text,
                                        textAlign: langIsRTL(lang) ? 'right' : 'left',
                                        borderColor: colors.border,
                                    },
                                ]}
                            />
                            {!!error && (
                                <Text style={{ color: colors.danger ?? '#d33', textAlign: langIsRTL(lang) ? 'right' : 'left' }}>
                                    {error}
                                </Text>
                            )}
                        </View>

                        <Button
                            title={t('Continue')}
                            loading={loading}
                            onPress={submit}
                            customStyle={{ marginTop: 8 }}
                        />
                    </View>
                </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}
