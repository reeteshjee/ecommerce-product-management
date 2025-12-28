import React, { useState, useEffect, useRef } from 'react';
import api from '../services/api';
import auth from '../services/auth';

// Get API base URL from environment variable
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api';

function ImportJobs() {
    const [importJobs, setImportJobs] = useState([]);
    const [loading, setLoading] = useState(true);
    const abortControllerRef = useRef(null);
    const pollingIntervalRef = useRef(null);

    const fetchImportJobs = async () => {
        try {
            const response = await api.get('/import-jobs');
            // Handle paginated response structure
            const jobs = response.data.data || response.data || [];
            setImportJobs(Array.isArray(jobs) ? jobs : []);
        } catch (error) {
            console.error('Error fetching import jobs:', error);
            setImportJobs([]); // Set empty array on error
        } finally {
            setLoading(false);
        }
    };

    const startStream = async () => {
            // Start fetch-based event stream using Authorization header (supports token auth)
            abortControllerRef.current = new AbortController();
            try {
                const token = auth.getToken();
                const streamUrl = `${API_BASE_URL}/import-jobs/stream`;
                const res = await fetch(streamUrl, {
                    headers: token ? { Authorization: `Bearer ${token}` } : {},
                    signal: abortControllerRef.current.signal,
                });

                if (!res.ok) {
                    throw new Error(`Stream failed: ${res.status} ${res.statusText}`);
                }

                if (!res.body) {
                    throw new Error('Response body is null');
                }

                const reader = res.body.getReader();
                const decoder = new TextDecoder();
                let buf = '';

                while (true) {
                    const { done, value } = await reader.read();
                    if (done) break;
                    buf += decoder.decode(value, { stream: true });
                    let index;
                    while ((index = buf.indexOf('\n\n')) !== -1) {
                        const chunk = buf.slice(0, index).trim();
                        buf = buf.slice(index + 2);
                        if (chunk.startsWith('data:')) {
                            const payload = chunk.replace(/^data:\s*/m, '');
                            try {
                                const jobs = JSON.parse(payload);
                                setImportJobs(Array.isArray(jobs) ? jobs : []);
                            } catch (e) {
                                console.error('Failed to parse stream payload', e);
                            }
                        }
                    }
                }
            } catch (err) {
                // AbortError is expected when component unmounts - don't log it as an error
                if (err.name === 'AbortError') {
                    return; // Clean abort, no need to handle
                }
                
                console.warn('Import jobs stream error, falling back to polling:', err.message);
                // fallback to polling
                pollingIntervalRef.current = setInterval(async () => {
                    try {
                        const response = await api.get('/import-jobs');
                        const jobs = response.data.data || response.data || [];
                        setImportJobs(Array.isArray(jobs) ? jobs : []);
                        const hasProcessing = (Array.isArray(jobs) ? jobs : []).some(j => j.status === 'processing' || j.status === 'pending');
                        if (!hasProcessing && pollingIntervalRef.current) {
                            clearInterval(pollingIntervalRef.current);
                            pollingIntervalRef.current = null;
                        }
                    } catch (e) {
                        console.error('Polling fallback failed:', e);
                    }
                }, 5000);
            }
    };

    useEffect(() => {
        // Fetch initial data first
        fetchImportJobs();

        // Start stream after a short delay to ensure initial fetch completes
        const streamTimeout = setTimeout(() => {
            startStream();
        }, 1000);

        return () => {
            // Cleanup: abort stream and clear polling interval
            clearTimeout(streamTimeout);
            if (abortControllerRef.current) {
                abortControllerRef.current.abort();
            }
            if (pollingIntervalRef.current) {
                clearInterval(pollingIntervalRef.current);
                pollingIntervalRef.current = null;
            }
        };
    }, []);

    const getStatusColor = (status) => {
        switch (status) {
            case 'completed':
                return 'bg-success';
            case 'failed':
                return 'bg-danger';
            case 'processing':
                return 'bg-warning';
            default:
                return 'bg-secondary';
        }
    };

    if (loading) {
        return (
            <div className="d-flex justify-content-center align-items-center" style={{ minHeight: '400px' }}>
                <div className="spinner-border text-primary" role="status">
                    <span className="visually-hidden">Loading...</span>
                </div>
            </div>
        );
    }

    return (
        <div>
            <div className="page-header">
                <div className="d-flex justify-content-between align-items-center">
                    <div>
                        <h1 className="page-title">Import Jobs</h1>
                        <p className="page-subtitle">Monitor your CSV import progress</p>
                    </div>
                    <button
                        className="btn btn-outline-secondary btn-sm"
                        onClick={fetchImportJobs}
                        title="Refresh import jobs"
                    >
                        <i className="bi bi-arrow-clockwise me-1"></i>
                        Refresh
                    </button>
                </div>
            </div>

            <div className="card card-professional mb-professional">
                <div className="card-body p-0">
                    {importJobs.length === 0 ? (
                        <div className="text-center py-5 text-muted">
                            <i className="bi bi-upload fs-1 text-muted mb-3"></i>
                            <h5 className="mb-2">No import jobs found</h5>
                            <p className="mb-0">Start importing products to see jobs here.</p>
                        </div>
                    ) : (
                        <div className="list-group list-group-flush">
                            {importJobs.map((job) => (
                                <div key={job.id} className="list-group-item px-4 py-3">
                                    <div className="row align-items-start">
                                        <div className="col-md-4">
                                            <h6 className="mb-1 fw-semibold text-dark">{job.file_name}</h6>
                                            <small className="text-muted">Started: {new Date(job.created_at).toLocaleString()}</small>
                                            <div className="mt-1">
                                                <small className={`badge ${job.import_mode === 'update_existing' ? 'bg-info' : 'bg-secondary'} me-1`}>
                                                    {job.import_mode === 'ignore_duplicates' ? 'Ignore Duplicates' : 'Update Existing'}
                                                </small>
                                            </div>
                                            {job.completed_at && (
                                                <div className="mt-1">
                                                    <small className="text-muted">Completed: {new Date(job.completed_at).toLocaleString()}</small>
                                                </div>
                                            )}
                                        </div>
                                        <div className="col-md-2 text-center">
                                            <span className={`badge ${getStatusColor(job.status)}`}>
                                                {job.status.charAt(0).toUpperCase() + job.status.slice(1)}
                                            </span>
                                        </div>
                                        <div className="col-md-3 text-center">
                                            <div className="progress mb-1" style={{ height: '8px' }}>
                                                <div
                                                    className={`progress-bar ${job.status === 'processing'
                                                            ? 'progress-bar-striped progress-bar-animated bg-primary'
                                                            : job.status === 'completed'
                                                                ? 'bg-success'
                                                                : job.status === 'failed'
                                                                    ? 'bg-danger'
                                                                    : 'bg-secondary'
                                                        }`}
                                                    role="progressbar"
                                                    style={{
                                                        width: job.status === 'completed'
                                                            ? '100%'
                                                            : `${job.progress_percentage || 0}%`
                                                    }}
                                                    aria-valuenow={
                                                        job.status === 'completed'
                                                            ? 100
                                                            : job.progress_percentage || 0
                                                    }
                                                    aria-valuemin="0"
                                                    aria-valuemax="100"
                                                ></div>
                                            </div>
                                            <small className={`fw-medium ${job.status === 'processing' ? 'text-primary' :
                                                    job.status === 'completed' ? 'text-success' :
                                                        job.status === 'failed' ? 'text-danger' : 'text-muted'
                                                }`}>
                                                {job.status === 'completed'
                                                    ? '100%'
                                                    : job.status === 'pending'
                                                        ? '0%'
                                                        : `${job.progress_percentage || 0}%`
                                                }
                                            </small>
                                        </div>
                                        <div className="col-md-3 text-center">
                                            <small className={`fw-medium ${job.status === 'processing' ? 'text-primary' :
                                                    job.status === 'completed' ? 'text-success' :
                                                        job.status === 'failed' ? 'text-danger' : 'text-muted'
                                                }`}>
                                                {job.status === 'completed'
                                                    ? `${job.total_rows || 0}/${job.total_rows || 0}`
                                                    : job.status === 'pending'
                                                        ? `0/${job.total_rows || 0}`
                                                        : `${job.processed_rows || 0}/${job.total_rows || 0}`
                                                }
                                            </small>
                                        </div>
                                    </div>
                                    {job.errors && job.errors.length > 0 && (
                                        <div className="mt-3">
                                            <details className="text-danger">
                                                <summary className="cursor-pointer small fw-medium">
                                                    View Errors ({job.failed_rows})
                                                </summary>
                                                <div className="mt-2">
                                                    {job.errors.slice(0, 5).map((error, index) => (
                                                        <div key={index} className="small text-danger mb-1">
                                                            • {error.error}
                                                        </div>
                                                    ))}
                                                    {job.errors.length > 5 && (
                                                        <div className="small text-muted">
                                                            ... and {job.errors.length - 5} more errors
                                                        </div>
                                                    )}
                                                </div>
                                            </details>
                                        </div>
                                    )}

                                    {/* Show skipped products details */}
                                    {job.skipped_products && job.skipped_products.length > 0 && (
                                        <div className="mt-3">
                                            <details className="text-warning">
                                                <summary className="cursor-pointer small fw-medium">
                                                    View Skipped Products ({job.skipped_count})
                                                </summary>
                                                <div className="mt-2">
                                                    {job.skipped_products.slice(0, 10).map((skipped, index) => (
                                                        <div key={index} className="small text-warning mb-1">
                                                            • Row {skipped.row}: SKU "{skipped.data.sku}" - {skipped.reason}
                                                        </div>
                                                    ))}
                                                    {job.skipped_products.length > 10 && (
                                                        <div className="small text-muted">
                                                            ... and {job.skipped_products.length - 10} more skipped products
                                                        </div>
                                                    )}
                                                </div>
                                            </details>
                                        </div>
                                    )}

                                    {/* Show updated products details */}
                                    {job.updated_products && job.updated_products.length > 0 && (
                                        <div className="mt-3">
                                            <details className="text-info">
                                                <summary className="cursor-pointer small fw-medium">
                                                    View Updated Products ({job.updated_count})
                                                </summary>
                                                <div className="mt-2">
                                                    {job.updated_products.slice(0, 10).map((updated, index) => (
                                                        <div key={index} className="small text-info mb-1">
                                                            • Row {updated.row}: SKU "{updated.data.sku}" - {updated.reason}
                                                        </div>
                                                    ))}
                                                    {job.updated_products.length > 10 && (
                                                        <div className="small text-muted">
                                                            ... and {job.updated_products.length - 10} more updated products
                                                        </div>
                                                    )}
                                                </div>
                                            </details>
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}

export default ImportJobs;
