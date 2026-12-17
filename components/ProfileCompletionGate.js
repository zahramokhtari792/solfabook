import React from 'react';
import { useSelector } from 'react-redux';

import CompleteProfile from '../screens/auth/CompleteProfile';

export default function ProfileCompletionGate({ children }) {
    const token = useSelector(state => state.auth?.token);
    const profileCompletionRequired = useSelector(
        state => state.user?.data?.profile_completion_required
    );

    if (token && profileCompletionRequired) {
        return <CompleteProfile />;
    }

    return children;
}
