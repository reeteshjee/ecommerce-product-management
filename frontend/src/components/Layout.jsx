import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

function Layout({ children }) {
    const { user, logout } = useAuth();
    const navigate = useNavigate();

    const handleLogout = async () => {
        await logout();
        navigate('/login');
    };

    return (
        <div className="min-vh-100 bg-light">
            <nav className="navbar navbar-expand-lg navbar-professional">
                <div className="container">
                    <span className="navbar-brand navbar-brand-professional mb-0 h1">
                        {user?.name || 'E-commerce Platform'}
                    </span>

                    <button className="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#navbarNav" aria-controls="navbarNav" aria-expanded="false" aria-label="Toggle navigation">
                        <span className="navbar-toggler-icon"></span>
                    </button>

                    <div className="collapse navbar-collapse" id="navbarNav">
                        <ul className="navbar-nav me-auto mb-2 mb-lg-0">
                            <li className="nav-item">
                                <Link to="/" className="nav-link nav-link-professional">
                                    <i className="bi bi-speedometer2 me-2"></i>Dashboard
                                </Link>
                            </li>
                            <li className="nav-item">
                                <Link to="/products" className="nav-link nav-link-professional">
                                    <i className="bi bi-box-seam me-2"></i>Products
                                </Link>
                            </li>
                            <li className="nav-item">
                                <Link to="/collections" className="nav-link nav-link-professional">
                                    <i className="bi bi-collection me-2"></i>Collections
                                </Link>
                            </li>
                            <li className="nav-item">
                                <Link to="/imports" className="nav-link nav-link-professional">
                                    <i className="bi bi-upload me-2"></i>Import Jobs
                                </Link>
                            </li>
                        </ul>

                        <div className="d-flex align-items-center">
                            <div className="d-flex align-items-center me-3">
                                <div className="bg-primary rounded-circle d-flex align-items-center justify-content-center text-white fw-bold" style={{width: '32px', height: '32px', fontSize: '14px'}}>
                                    {user?.name?.charAt(0)?.toUpperCase()}
                                </div>
                                <span className="ms-2 text-muted d-none d-sm-inline">
                                    {user?.name}
                                </span>
                            </div>
                            <button
                                onClick={handleLogout}
                                className="btn btn-outline-danger btn-sm"
                            >
                                <i className="bi bi-box-arrow-right me-1"></i>Logout
                            </button>
                        </div>
                    </div>
                </div>
            </nav>

            <main className="container py-4">
                <div className="row">
                    <div className="col-12">
                        {children}
                    </div>
                </div>
            </main>
        </div>
    );
}

export default Layout;
