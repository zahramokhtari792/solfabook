import React, { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useDispatch, useSelector } from 'react-redux';

import { useAppTheme } from '../context/ThemeProvider';
import { fetchUser } from '../slices/userSlice';
import CompleteProfile from '../screens/auth/CompleteProfile';

export default function ProfileCompletionGate({ children }) {
    const dispatch = useDispatch();
    const token = useSelector(state => state.auth?.token);
    const user = useSelector(state => state.user);

    useEffect(() => {
        if (token && !user?.data && !user?.loading && !user?.error) {
            dispatch(fetchUser(token));
        }
    }, [token, user?.data, user?.loading, user?.error, dispatch]);

    const { colors } = useAppTheme();

    if (token && !user?.data && user?.loading) {
        return (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}>
                <ActivityIndicator size="large" color={colors.primaryText} />
            </View>
        );
    }

    if (token && user?.data?.profile_completion_required) {
        return <CompleteProfile />;
    }

    return children;
}
