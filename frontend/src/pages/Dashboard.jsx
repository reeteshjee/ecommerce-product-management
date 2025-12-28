import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api';

function Dashboard() {
    const [stats, setStats] = useState({
        total_products: 0,
        total_collections: 0,
        active_imports: 0,
        completed_imports: 0,
    });
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetchStats();
    }, []);

    const fetchStats = async () => {
        try {
            const [productsRes, collectionsRes, importsRes] = await Promise.all([
                api.get('/products?per_page=1'),
                api.get('/collections?per_page=1'),
                api.get('/import-jobs/statistics'),
            ]);

            setStats({
                total_products: productsRes.data.total || 0,
                total_collections: collectionsRes.data.total || 0,
                active_imports: importsRes.data.processing_imports || 0,
                completed_imports: importsRes.data.completed_imports || 0,
            });
        } catch (error) {
            console.error('Error fetching stats:', error);
        } finally {
            setLoading(false);
        }
    };

    if (loading) {
        return (
            <div className="d-flex justify-content-center align-items-center" style={{minHeight: '400px'}}>
                <div className="spinner-border text-primary" role="status">
                    <span className="visually-hidden">Loading...</span>
                </div>
            </div>
        );
    }

    const statCards = [
        {
            title: 'Total Products',
            value: stats.total_products,
            icon: 'bi bi-box-seam',
            color: 'bg-primary',
            textColor: 'text-primary'
        },
        {
            title: 'Total Collections',
            value: stats.total_collections,
            icon: 'bi bi-collection',
            color: 'bg-success',
            textColor: 'text-success'
        },
        {
            title: 'Active Imports',
            value: stats.active_imports,
            icon: 'bi bi-lightning',
            color: 'bg-warning',
            textColor: 'text-warning'
        },
        {
            title: 'Completed Imports',
            value: stats.completed_imports,
            icon: 'bi bi-check-circle',
            color: 'bg-info',
            textColor: 'text-info'
        },
    ];

    return (
        <div>
            <div className="page-header">
                <h1 className="page-title">Dashboard</h1>
                <p className="page-subtitle">Welcome to your e-commerce platform</p>
            </div>

            <div className="row g-4 mb-professional">
                {statCards.map((card, index) => (
                    <div key={index} className="col-md-6 col-lg-3">
                        <div className="card card-professional h-100">
                            <div className="card-body d-flex align-items-center">
                                <div className={`${card.color} rounded-circle d-flex align-items-center justify-content-center me-3`} style={{width: '48px', height: '48px'}}>
                                    <i className={`${card.icon} text-white fs-5`}></i>
                                </div>
                                <div className="flex-grow-1">
                                    <h3 className="h2 mb-0 fw-bold text-dark">
                                        {card.value.toLocaleString()}
                                    </h3>
                                    <p className="text-muted mb-0 small fw-medium">
                                        {card.title}
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>
                ))}
            </div>

            {/* Quick Actions */}
            <div className="card card-professional mb-professional">
                <div className="card-header bg-white border-bottom-0">
                    <h3 className="h5 mb-0 fw-semibold text-dark">
                        <i className="bi bi-gear me-2"></i>Quick Actions
                    </h3>
                </div>
                <div className="card-body">
                    <div className="row g-3">
                        <div className="col-md-6 col-lg-3">
                            <Link to="/products" className="btn btn-professional-secondary w-100 d-flex align-items-center justify-content-center">
                                <i className="bi bi-box-seam me-2"></i>
                                Manage Products
                            </Link>
                        </div>
                        <div className="col-md-6 col-lg-3">
                            <Link to="/collections" className="btn btn-professional-secondary w-100 d-flex align-items-center justify-content-center">
                                <i className="bi bi-collection me-2"></i>
                                Manage Collections
                            </Link>
                        </div>
                        <div className="col-md-6 col-lg-3">
                            <Link to="/imports" className="btn btn-professional-secondary w-100 d-flex align-items-center justify-content-center">
                                <i className="bi bi-upload me-2"></i>
                                View Import Jobs
                            </Link>
                        </div>
                        <div className="col-md-6 col-lg-3">
                            <button
                                onClick={() => window.location.reload()}
                                className="btn btn-professional-secondary w-100 d-flex align-items-center justify-content-center"
                            >
                                <i className="bi bi-arrow-clockwise me-2"></i>
                                Refresh Stats
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

export default Dashboard;
