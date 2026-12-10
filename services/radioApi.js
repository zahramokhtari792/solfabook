import axios from 'axios';
import { uri } from './URL';

const RADIO_API_URL = `${uri}/radio`;

const makeHeaders = token => ({
    Accept: 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
});

export const getPodcastCategories = async ({ signal } = {}) => {
    const response = await axios.get(`${RADIO_API_URL}/podcast-categories`, {
        signal,
        headers: {
            Accept: 'application/json',
        },
        timeout: 20000,
    });

    const categories = response?.data?.data;

    return Array.isArray(categories) ? categories : [];
};

export const getAllPodcasts = async ({
    nextUrl = null,
    signal,
    perPage = 20,
} = {}) => {
    const response = await axios.get(
        nextUrl ?? `${RADIO_API_URL}/podcasts`,
        {
            signal,
            params: nextUrl ? undefined : { per_page: perPage },
            headers: {
                Accept: 'application/json',
            },
            timeout: 20000,
        },
    );

    return {
        podcasts: Array.isArray(response?.data?.data)
            ? response.data.data
            : [],
        nextUrl: response?.data?.links?.next ?? null,
    };
};

export const getPodcastsByCategory = async ({
    categoryId,
    nextUrl = null,
    signal,
}) => {
    if (!categoryId && !nextUrl) {
        throw new Error('شناسه دسته‌بندی ارسال نشده است.');
    }

    const url =
        nextUrl ??
        `${RADIO_API_URL}/podcast-categories/${categoryId}/podcasts`;

    const response = await axios.get(url, {
        signal,
        headers: {
            Accept: 'application/json',
        },
        timeout: 20000,
    });

    return {
        podcasts: Array.isArray(response?.data?.data)
            ? response.data.data
            : [],

        nextUrl: response?.data?.links?.next ?? null,
    };
};


export const searchPodcasts = async ({
    search,
    nextUrl = null,
    signal,
}) => {
    const normalizedSearch = String(search ?? '').trim();

    if (!normalizedSearch && !nextUrl) {
        return {
            podcasts: [],
            nextUrl: null,
        };
    }

    const url =
        nextUrl ??
        `${RADIO_API_URL}/podcasts/search`;

    const response = await axios.get(url, {
        signal,
        params: nextUrl
            ? undefined
            : {
                q: normalizedSearch,
            },
        headers: {
            Accept: 'application/json',
        },
        timeout: 20000,
    });

    return {
        podcasts: Array.isArray(response?.data?.data)
            ? response.data.data
            : [],

        nextUrl: response?.data?.links?.next ?? null,
    };
};

export const getPodcastDetails = async ({
    podcastId,
    token,
    signal,
}) => {
    const response = await axios.get(
        `${RADIO_API_URL}/podcasts/${podcastId}`,
        {
            signal,
            headers: makeHeaders(token),
            timeout: 20000,
        },
    );

    return response?.data?.data ?? null;
};

export const likePodcast = async ({ podcastId, token }) => {
    const response = await axios.post(
        `${RADIO_API_URL}/podcasts/${podcastId}/like`,
        {},
        {
            headers: makeHeaders(token),
            timeout: 20000,
        },
    );

    return response?.data?.data ?? null;
};

export const unlikePodcast = async ({ podcastId, token }) => {
    const response = await axios.delete(
        `${RADIO_API_URL}/podcasts/${podcastId}/like`,
        {
            headers: makeHeaders(token),
            timeout: 20000,
        },
    );

    return response?.data?.data ?? null;
};

export const registerPodcastPlay = async ({
    podcastId,
    clientUuid,
    token,
}) => {
    const response = await axios.post(
        `${RADIO_API_URL}/podcasts/${podcastId}/plays`,
        {
            client_uuid: clientUuid,
        },
        {
            headers: makeHeaders(token),
            timeout: 20000,
        },
    );

    return response?.data?.data ?? null;
};


export const getFavoritePodcasts = async ({
    token,
    nextUrl = null,
    signal,
    perPage = 20,
}) => {
    if (!token) {
        throw new Error('برای دریافت علاقه‌مندی‌ها، ورود به حساب کاربری الزامی است.');
    }

    const url =
        nextUrl ??
        `${RADIO_API_URL}/podcasts/favorites`;

    const response = await axios.get(url, {
        signal,
        params: nextUrl
            ? undefined
            : {
                per_page: perPage,
            },
        headers: makeHeaders(token),
        timeout: 20000,
    });

    return {
        podcasts: Array.isArray(response?.data?.data)
            ? response.data.data
            : [],
        nextUrl: response?.data?.links?.next ?? null,
    };
};