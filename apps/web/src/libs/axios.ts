import axios from 'axios';
import { API_URL } from '@/config/env';
import Cookies from 'js-cookie';

let isRefreshing = false;
let failedQueue: { resolve: (token: string | null) => void; reject: (error: any) => void }[] = [];

const processQueue = (error: any, token: string | null = null) => {
    failedQueue.forEach(prom => {
        if (error) {
            prom.reject(error);
        } else {
            prom.resolve(token);
        }
    });
    failedQueue = [];
};
const axiosInstance = axios.create({
    baseURL: API_URL,
    withCredentials: true, // Send cookies with cross-origin requests
    validateStatus: (status) => status >= 200 && status < 300,
});

axiosInstance.interceptors.request.use(
    (config) => {
        // CSRF Protection: Read cookie and set header
        const csrfToken = Cookies.get('csrftoken');
        if (csrfToken) {
            config.headers['X-CSRFToken'] = csrfToken;
        }
        return config;
    }
);

// Token Refresh Interceptor
axiosInstance.interceptors.response.use(
    (response) => response,
    async (error) => {
        const originalRequest = error.config;

        if (error.response?.status === 401 && !originalRequest._retry) {
            if (isRefreshing) {
                return new Promise(function (resolve, reject) {
                    failedQueue.push({ resolve, reject });
                }).then(token => {
                    originalRequest.headers['Authorization'] = 'Bearer ' + token;
                    return axiosInstance(originalRequest);
                }).catch(err => {
                    return Promise.reject(err);
                });
            }

            originalRequest._retry = true;
            isRefreshing = true;

            try {
                // Call backend refresh endpoint
                // We rely on the HttpOnly refresh_token cookie being sent automatically
                const rs = await axios.post(
                    `${API_URL}/api/auth/refresh/`,
                    {},
                    { withCredentials: true }
                );

                const { access } = rs.data;

                // Update default headers with new token
                axiosInstance.defaults.headers.common['Authorization'] = 'Bearer ' + access;
                originalRequest.headers['Authorization'] = 'Bearer ' + access;

                processQueue(null, access);
                return axiosInstance(originalRequest);
            } catch (_error) {
                processQueue(_error, null);
                // Redirect to login if refresh fails (refresh token expired)
                if (typeof window !== 'undefined') {
                    window.location.href = '/login';
                }
                return Promise.reject(_error);
            } finally {
                isRefreshing = false;
            }
        }

        return Promise.reject(error);
    }
);

// Request Logging (Development only)
if (process.env.NODE_ENV === 'development') {
    axiosInstance.interceptors.request.use(request => {
        console.log('[API Request]', request.method?.toUpperCase(), request.url);
        return request;
    });

    axiosInstance.interceptors.response.use(
        response => {
            console.log('[API Response]', response.status, response.config.url);
            return response;
        },
        error => {
            const status = error.response?.status;
            const url = error.config?.url || '';
            const isExpectedGithub404 = status === 404 && (url.includes('/api/github/connection/') || url.includes('/github-repo/'));
            const isExpectedGithub409 = status === 409 && url.includes('/github-repo/');

            const isCanceled = error.code === 'ERR_CANCELED';
            if (!isExpectedGithub404 && !isExpectedGithub409 && !isCanceled) {
                console.error('[API Error]', status, url, error.message);
            }
            return Promise.reject(error);
        }
    );
}

export default axiosInstance;
