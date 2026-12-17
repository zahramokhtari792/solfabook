import React, { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';

import { fetchUser } from '../slices/userSlice';
import CompleteProfile from '../screens/auth/CompleteProfile';
import { useInternetStatus } from '../hooks/useInternetStatus';

export default function ProfileCompletionGate({ children }) {
    const dispatch = useDispatch();
    const token = useSelector(state => state.auth?.token);
    const user = useSelector(state => state.user);
    const isOnline = useInternetStatus();

    useEffect(() => {
        if (isOnline && token && !user?.data && !user?.loading && !user?.error) {
            dispatch(fetchUser(token));
        }
    }, [isOnline, token, user?.data, user?.loading, user?.error, dispatch]);

    if (token && user?.data?.profile_completion_required) {
        return <CompleteProfile />;
    }

    return children;
}
