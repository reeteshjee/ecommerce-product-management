import axios from 'axios';

// Get API URL from environment variable, default to localhost:8000/api
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api';

const api = axios.create({
    baseURL: API_BASE_URL,
    headers: {
        'Content-Type': 'application/json',
    },
});

// Request interceptor to add auth token
api.interceptors.request.use(
    (config) => {
        const token = localStorage.getItem('token');
        if (token) {
            config.headers.Authorization = `Bearer ${token}`;
        }
        return config;
    },
    (error) => {
        return Promise.reject(error);
    }
);

// Response interceptor to handle errors
api.interceptors.response.use(
    (response) => response,
    (error) => {
        if (error.response?.status === 401) {
            localStorage.removeItem('token');
            delete api.defaults.headers.common['Authorization'];
            
            // Don't redirect if we're already on the login page or if it's a login/register request
            // This allows the Login component to handle and display the error
            const isLoginOrRegister = error.config?.url?.includes('/login') || error.config?.url?.includes('/register');
            const isOnLoginPage = window.location.pathname === '/login';
            
            if (!isLoginOrRegister && !isOnLoginPage) {
                window.location.href = '/login';
            }
        }
        return Promise.reject(error);
    }
);

export default api;
