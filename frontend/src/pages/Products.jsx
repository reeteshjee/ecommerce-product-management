import React, { useState, useEffect } from 'react';
import api from '../services/api';

function Products() {
    const [products, setProducts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [importLoading, setImportLoading] = useState(false);
    const [currentPage, setCurrentPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [totalProducts, setTotalProducts] = useState(0);
    const [importMode, setImportMode] = useState('ignore_duplicates');
    const [uploadProgress, setUploadProgress] = useState({
        percentage: 0,
        uploaded: 0,
        total: 0,
        fileName: '',
        speed: 0,
        timeRemaining: 0,
    });
    const [notification, setNotification] = useState({
        show: false,
        message: '',
        type: 'success', // success, error, warning, info
        title: '',
    });

    useEffect(() => {
        fetchProducts();
    }, [currentPage]);

    const fetchProducts = async () => {
        try {
            const response = await api.get(`/products?page=${currentPage}`);
            setProducts(response.data.data);
            setTotalPages(response.data.last_page);
            setTotalProducts(response.data.total);
        } catch (error) {
            console.error('Error fetching products:', error);
        } finally {
            setLoading(false);
        }
    };

    const formatFileSize = (bytes) => {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    };

    const formatTime = (seconds) => {
        if (seconds < 60) return `${Math.round(seconds)}s`;
        const mins = Math.floor(seconds / 60);
        const secs = Math.round(seconds % 60);
        return `${mins}m ${secs}s`;
    };

    const showNotification = (message, type = 'success', title = '') => {
        setNotification({
            show: true,
            message,
            type,
            title,
        });
        
        // Auto-hide after 5 seconds for success, 8 seconds for errors
        const timeout = type === 'error' ? 8000 : 5000;
        setTimeout(() => {
            setNotification(prev => ({ ...prev, show: false }));
        }, timeout);
    };

    const parseErrorMessage = (error, file) => {
        const fileSizeMB = parseFloat((file.size / (1024 * 1024)).toFixed(2));
        const maxSizeMB = 500;
        const maxSizeBytes = 500 * 1024 * 1024;
        
        if (error.response?.status === 413) {
            const errorData = error.response?.data;
            const isFileTooLarge = file.size > maxSizeBytes;
            
            if (errorData?.file_size && errorData?.max_size) {
                const backendFileSize = parseFloat(errorData.file_size);
                if (backendFileSize > errorData.max_size) {
                    return {
                        title: 'File Too Large',
                        message: `File "${errorData.file_name || file.name}" is too large. File size: ${errorData.file_size}MB. Maximum allowed: ${errorData.max_size}MB. Please use a smaller file or split your CSV into multiple files.`,
                    };
                } else {
                    return {
                        title: 'Upload Failed',
                        message: `Server configuration issue. File "${file.name}" (${fileSizeMB}MB) is within the ${maxSizeMB}MB limit, but the server rejected it. This may be due to PHP configuration limits.`,
                    };
                }
            } else if (isFileTooLarge) {
                return {
                    title: 'File Too Large',
                    message: `File "${file.name}" is too large. File size: ${fileSizeMB}MB. Maximum allowed: ${maxSizeMB}MB. Please use a smaller file or split your CSV into multiple files.`,
                };
            } else {
                return {
                    title: 'Upload Failed',
                    message: `Server configuration issue. File "${file.name}" (${fileSizeMB}MB) is within the ${maxSizeMB}MB limit, but the server rejected it. This may be due to PHP configuration limits (upload_max_filesize or post_max_size).`,
                };
            }
        } else if (error.response?.data?.message) {
            const message = error.response.data.message;
            if (message.includes('too large') && !message.includes(fileSizeMB)) {
                return {
                    title: 'Upload Error',
                    message: `${message} File: "${file.name}". File size: ${fileSizeMB}MB. Maximum allowed: ${maxSizeMB}MB.`,
                };
            }
            return {
                title: 'Upload Error',
                message: message,
            };
        } else if (error.response?.data?.errors) {
            const errors = error.response.data.errors;
            const fileErrors = errors.file || [];
            const validationMessage = fileErrors.join(', ') || 'Validation failed';
            
            const isSizeError = validationMessage.includes('too large') || 
                               validationMessage.includes('max') ||
                               validationMessage.includes('exceed');
            
            if (isSizeError) {
                if (file.size > maxSizeBytes) {
                    return {
                        title: 'File Too Large',
                        message: `${validationMessage} File: "${file.name}". File size: ${fileSizeMB}MB. Maximum allowed: ${maxSizeMB}MB.`,
                    };
                } else {
                    return {
                        title: 'Validation Error',
                        message: `Validation error: ${validationMessage} File: "${file.name}". File size: ${fileSizeMB}MB (within ${maxSizeMB}MB limit). This appears to be a configuration issue.`,
                    };
                }
            }
            return {
                title: 'Validation Error',
                message: validationMessage,
            };
        } else {
            return {
                title: 'Import Failed',
                message: error.message || 'Unknown error occurred',
            };
        }
    };

    const handleFileImport = async (event) => {
        const file = event.target.files[0];
        if (!file) return;

        // Check file size on client side first (500MB = 500 * 1024 * 1024 bytes)
        const maxSizeBytes = 500 * 1024 * 1024; // 500MB
        const maxSizeMB = 500;
        const fileSizeMB = (file.size / (1024 * 1024)).toFixed(2);
        
        if (file.size > maxSizeBytes) {
            showNotification(
                `File "${file.name}" is too large. File size: ${fileSizeMB}MB. Maximum allowed: ${maxSizeMB}MB. Please use a smaller file or split your CSV into multiple files.`,
                'error',
                'File Too Large'
            );
            event.target.value = '';
            return;
        }

        const formData = new FormData();
        formData.append('file', file);
        formData.append('import_mode', importMode);

        // Initialize upload progress
        setUploadProgress({
            percentage: 0,
            uploaded: 0,
            total: file.size,
            fileName: file.name,
            speed: 0,
            timeRemaining: 0,
        });

        setImportLoading(true);
        
        let uploadStartTime = Date.now();
        let lastUploaded = 0;
        let lastTime = uploadStartTime;

        try {
            const response = await api.post('/products/import', formData, {
                headers: {
                    'Content-Type': 'multipart/form-data',
                },
                onUploadProgress: (progressEvent) => {
                    const { loaded, total } = progressEvent;
                    const percentage = Math.round((loaded * 100) / total);
                    
                    // Calculate upload speed
                    const now = Date.now();
                    const timeDiff = (now - lastTime) / 1000; // seconds
                    const bytesDiff = loaded - lastUploaded;
                    
                    if (timeDiff > 0) {
                        const speed = bytesDiff / timeDiff; // bytes per second
                        const remaining = total - loaded;
                        const timeRemaining = remaining / speed; // seconds
                        
                        setUploadProgress({
                            percentage,
                            uploaded: loaded,
                            total,
                            fileName: file.name,
                            speed,
                            timeRemaining: isFinite(timeRemaining) ? timeRemaining : 0,
                        });
                        
                        lastUploaded = loaded;
                        lastTime = now;
                    } else {
                        setUploadProgress(prev => ({
                            ...prev,
                            percentage,
                            uploaded: loaded,
                        }));
                    }
                },
            });
            
            // Reset progress on success
            setUploadProgress({
                percentage: 0,
                uploaded: 0,
                total: 0,
                fileName: '',
                speed: 0,
                timeRemaining: 0,
            });
            
            showNotification(
                'Import started successfully! Check the Import Jobs page for progress.',
                'success',
                'Import Started'
            );
        } catch (error) {
            // Reset progress on error
            setUploadProgress({
                percentage: 0,
                uploaded: 0,
                total: 0,
                fileName: '',
                speed: 0,
                timeRemaining: 0,
            });
            
            // Parse and show error notification
            const errorInfo = parseErrorMessage(error, file);
            showNotification(errorInfo.message, 'error', errorInfo.title);
        } finally {
            setImportLoading(false);
            event.target.value = '';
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

    return (
        <div>
            <div className="page-header">
                <div className="d-flex justify-content-between align-items-center">
                    <div>
                        <h1 className="page-title">
                            Products
                            {totalProducts > 0 && (
                                <span className="badge bg-primary ms-2 fs-6">
                                    {totalProducts.toLocaleString()}
                                </span>
                            )}
                        </h1>
                        <p className="page-subtitle">Manage your product catalog</p>
                    </div>
                    <div className="d-flex gap-2 align-items-center">
                        <div className="d-flex align-items-center gap-2">
                            <label className="form-label mb-0 fw-semibold small">If Duplicate SKU:</label>
                            <select
                                className="form-select form-select-sm"
                                value={importMode}
                                onChange={(e) => setImportMode(e.target.value)}
                                disabled={importLoading}
                                style={{ width: 'auto', minWidth: '140px' }}
                            >
                                <option value="ignore_duplicates">Ignore Duplicates</option>
                                <option value="update_existing">Update Existing</option>
                            </select>
                        </div>
                        <label className="btn btn-outline-primary">
                            <i className="bi bi-upload me-2"></i>
                        <input
                            type="file"
                            accept=".csv"
                            onChange={handleFileImport}
                            disabled={importLoading}
                                className="d-none"
                        />
                        {importLoading ? 'Uploading...' : 'Import CSV'}
                    </label>
                        </div>
                </div>
            </div>

            {/* Toast Notification */}
            <div
                className="toast-container position-fixed top-0 end-0 p-3"
                style={{ zIndex: 1055 }}
            >
                <div
                    className={`toast ${notification.show ? 'show' : ''}`}
                    role="alert"
                    aria-live="assertive"
                    aria-atomic="true"
                    style={{ minWidth: '350px', maxWidth: '500px' }}
                >
                    <div className={`toast-header ${notification.type === 'error' ? 'bg-danger text-white' : notification.type === 'success' ? 'bg-success text-white' : notification.type === 'warning' ? 'bg-warning' : 'bg-info text-white'}`}>
                        <i className={`bi ${notification.type === 'error' ? 'bi-exclamation-triangle-fill' : notification.type === 'success' ? 'bi-check-circle-fill' : notification.type === 'warning' ? 'bi-exclamation-triangle-fill' : 'bi-info-circle-fill'} me-2`}></i>
                        <strong className="me-auto">{notification.title || (notification.type === 'error' ? 'Error' : notification.type === 'success' ? 'Success' : 'Notification')}</strong>
                        <button
                            type="button"
                            className={`btn-close ${notification.type === 'error' || notification.type === 'success' || notification.type === 'info' ? 'btn-close-white' : ''}`}
                            onClick={() => setNotification(prev => ({ ...prev, show: false }))}
                            aria-label="Close"
                        ></button>
                    </div>
                    <div className="toast-body">
                        <div className="text-break">{notification.message}</div>
                    </div>
                </div>
            </div>

            {/* Upload Progress Bar */}
            {importLoading && uploadProgress.total > 0 && (
                <div className="card card-professional mb-3">
                    <div className="card-body">
                        <div className="d-flex justify-content-between align-items-center mb-2">
                            <div>
                                <h6 className="mb-1 fw-semibold">
                                    <i className="bi bi-upload me-2"></i>
                                    Uploading: {uploadProgress.fileName}
                                </h6>
                                <small className="text-muted">
                                    {formatFileSize(uploadProgress.uploaded)} / {formatFileSize(uploadProgress.total)}
                                    {uploadProgress.speed > 0 && (
                                        <span className="ms-2">
                                            • {formatFileSize(uploadProgress.speed)}/s
                                            {uploadProgress.timeRemaining > 0 && (
                                                <span> • {formatTime(uploadProgress.timeRemaining)} remaining</span>
                                            )}
                                        </span>
                                    )}
                                </small>
                            </div>
                            <div className="text-end">
                                <span className="fw-bold text-primary">{uploadProgress.percentage}%</span>
                            </div>
                        </div>
                        <div className="progress" style={{ height: '10px' }}>
                            <div
                                className="progress-bar progress-bar-striped progress-bar-animated bg-primary"
                                role="progressbar"
                                style={{ width: `${uploadProgress.percentage}%` }}
                                aria-valuenow={uploadProgress.percentage}
                                aria-valuemin="0"
                                aria-valuemax="100"
                            ></div>
                        </div>
                    </div>
                </div>
            )}



            <div className="card card-professional mb-professional">
                <div className="card-body p-0">
                    {products.length === 0 ? (
                        <div className="text-center py-5 text-muted">
                            <i className="bi bi-box-seam fs-1 text-muted mb-3"></i>
                            <h5 className="mb-2">No products found</h5>
                            <p className="mb-0">Import some products using the CSV import feature above.</p>
                        </div>
                    ) : (
                        <div className="list-group list-group-flush">
                            {products.map((product) => (
                                <div key={product.id} className="list-group-item px-4 py-3">
                                    <div className="row align-items-center">
                                        <div className="col-md-6">
                                            <h6 className="mb-1 fw-semibold text-dark">{product.name}</h6>
                                            {product.sku && (
                                                <small className="text-muted">SKU: {product.sku}</small>
                                            )}
                                            <p className="mb-0 text-muted small mt-1">{product.description}</p>
                                        </div>
                                        <div className="col-md-2 text-center">
                                            <span className="badge bg-success">${product.price}</span>
                                        </div>
                                        <div className="col-md-2 text-center">
                                            <span className={`badge ${product.is_active ? 'bg-success' : 'bg-danger'}`}>
                                                {product.is_active ? 'Active' : 'Inactive'}
                                            </span>
                                        </div>
                                        <div className="col-md-2 text-center">
                                            <span className="text-muted small">Stock: {product.stock_quantity}</span>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            {totalPages > 1 && (
                <nav aria-label="Product pagination" className="d-flex justify-content-center">
                    <ul className="pagination">
                        <li className={`page-item ${currentPage === 1 ? 'disabled' : ''}`}>
                            <button
                                className="page-link"
                                onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                                disabled={currentPage === 1}
                            >
                                Previous
                            </button>
                        </li>
                        <li className="page-item active">
                            <span className="page-link">
                            Page {currentPage} of {totalPages}
                        </span>
                        </li>
                        <li className={`page-item ${currentPage === totalPages ? 'disabled' : ''}`}>
                            <button
                                className="page-link"
                                onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
                                disabled={currentPage === totalPages}
                            >
                                Next
                            </button>
                        </li>
                    </ul>
                    </nav>
            )}
        </div>
    );
}

export default Products;
