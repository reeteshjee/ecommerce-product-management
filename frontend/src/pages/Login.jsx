import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

function Login() {
    const [formData, setFormData] = useState({
        email: '',
        password: '',
    });
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const [isRegister, setIsRegister] = useState(false);

    const { login, register } = useAuth();
    const navigate = useNavigate();

    const handleChange = (e) => {
        setFormData({
            ...formData,
            [e.target.name]: e.target.value,
        });
        // Clear messages when user starts typing
        if (error) {
            setError('');
        }
        if (success) {
            setSuccess('');
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError('');
        setSuccess('');

        try {
            if (isRegister) {
                await register({
                    name: formData.name,
                    email: formData.email,
                    password: formData.password,
                    password_confirmation: formData.password_confirmation,
                });
                setIsRegister(false);
                setSuccess('Registration successful! Please login.');
                // Clear form data
                setFormData({
                    email: formData.email,
                    password: '',
                });
            } else {
                await login(formData.email, formData.password);
                navigate('/');
            }
        } catch (error) {
            setError(error.response?.data?.message || 'An error occurred');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-vh-100 d-flex align-items-center justify-content-center bg-light py-5">
            <div className="container">
                <div className="row justify-content-center">
                    <div className="col-md-6 col-lg-5">
                        <div className="card card-professional shadow">
                            <div className="card-body p-5">
                                <div className="text-center mb-4">
                                    <h2 className="h3 fw-bold text-dark mb-2">
                                        {isRegister ? 'Create your account' : 'Welcome back'}
                                    </h2>
                                    <p className="text-muted">
                                        {isRegister ? 'Get started with your e-commerce platform' : 'Sign in to access your dashboard'}
                                    </p>
                                </div>

                                <form className="form-professional" onSubmit={handleSubmit}>
                                    {error && (
                                        <div className="alert alert-danger" role="alert">
                                            <i className="bi bi-exclamation-triangle me-2"></i>
                                            {error}
                                        </div>
                                    )}
                                    {success && (
                                        <div className="alert alert-success" role="alert">
                                            <i className="bi bi-check-circle me-2"></i>
                                            {success}
                                        </div>
                                    )}

                                    {isRegister && (
                                        <div className="mb-3">
                                            <label htmlFor="name" className="form-label fw-semibold">
                                                Name
                                            </label>
                                            <input
                                                id="name"
                                                name="name"
                                                type="text"
                                                required
                                                value={formData.name}
                                                onChange={handleChange}
                                                className="form-control"
                                                placeholder="Your Company Name"
                                            />
                                        </div>
                                    )}

                                    <div className="mb-3">
                                        <label htmlFor="email" className="form-label fw-semibold">
                                            Email address
                                        </label>
                                        <input
                                            id="email"
                                            name="email"
                                            type="email"
                                            required
                                            value={formData.email}
                                            onChange={handleChange}
                                            className="form-control"
                                            placeholder="john@example.com"
                                        />
                                    </div>

                                    <div className="mb-3">
                                        <label htmlFor="password" className="form-label fw-semibold">
                                            Password
                                        </label>
                                        <input
                                            id="password"
                                            name="password"
                                            type="password"
                                            required
                                            value={formData.password}
                                            onChange={handleChange}
                                            className="form-control"
                                            placeholder="••••••••"
                                        />
                                    </div>

                                    {isRegister && (
                                        <div className="mb-3">
                                            <label htmlFor="password_confirmation" className="form-label fw-semibold">
                                                Confirm Password
                                            </label>
                                            <input
                                                id="password_confirmation"
                                                name="password_confirmation"
                                                type="password"
                                                required
                                                value={formData.password_confirmation}
                                                onChange={handleChange}
                                                className="form-control"
                                                placeholder="••••••••"
                                            />
                                        </div>
                                    )}

                                    <div className="d-grid">
                                        <button
                                            type="submit"
                                            disabled={loading}
                                            className="btn btn-professional-primary"
                                        >
                                            {loading ? (
                                                <>
                                                    <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
                                                    Processing...
                                                </>
                                            ) : (
                                                <>
                                                    <i className={`bi ${isRegister ? 'bi-person-plus' : 'bi-box-arrow-in-right'} me-2`}></i>
                                                    {isRegister ? 'Create Account' : 'Sign In'}
                                                </>
                                            )}
                                        </button>
                                    </div>

                                    <div className="text-center mt-3">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setIsRegister(!isRegister);
                                                setError('');
                                                setSuccess('');
                                            }}
                                            className="btn btn-link text-decoration-none p-0"
                                        >
                                            {isRegister ? 'Already have an account? Sign in' : "Don't have an account? Register"}
                                        </button>
                                    </div>
                                </form>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

export default Login;
