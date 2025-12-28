import React, { useState, useEffect } from 'react';
import api from '../services/api';

function Collections() {
    const [collections, setCollections] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [showEditModal, setShowEditModal] = useState(false);
    const [showBulkUpdateModal, setShowBulkUpdateModal] = useState(false);
    const [showBulkDeleteModal, setShowBulkDeleteModal] = useState(false);
    const [showProductsModal, setShowProductsModal] = useState(false);
    const [managingCollection, setManagingCollection] = useState(null);
    const [collectionProducts, setCollectionProducts] = useState([]);
    const [availableProducts, setAvailableProducts] = useState([]);
    const [productsLoading, setProductsLoading] = useState(false);
    const [editingCollection, setEditingCollection] = useState(null);
    const [selectedCollections, setSelectedCollections] = useState([]);
    const [selectAll, setSelectAll] = useState(false);
    const [formData, setFormData] = useState({
        name: '',
        description: '',
        is_active: true
    });
    const [bulkFormData, setBulkFormData] = useState({
        is_active: null
    });
    const [formLoading, setFormLoading] = useState(false);
    const [bulkLoading, setBulkLoading] = useState(false);
    const [currentPage, setCurrentPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [statistics, setStatistics] = useState(null);
    const [productsPage, setProductsPage] = useState(1);
    const [productsHasMore, setProductsHasMore] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);

    useEffect(() => {
        fetchCollections();
        fetchStatistics();
    }, []);

    useEffect(() => {
        fetchCollections();
    }, [currentPage, searchTerm]);

    const fetchCollections = async () => {
        try {
            const response = await api.get('/collections', {
                params: {
                    page: currentPage,
                    search: searchTerm || undefined,
                    per_page: 10
                }
            });
            setCollections(response.data.data);
            setTotalPages(response.data.last_page);
        } catch (error) {
            console.error('Error fetching collections:', error);
        } finally {
            setLoading(false);
        }
    };

    const fetchStatistics = async () => {
        try {
            const response = await api.get('/collections/statistics');
            setStatistics(response.data);
        } catch (error) {
            console.error('Error fetching collection statistics:', error);
        }
    };

    const handleFormChange = (e) => {
        const { name, value, type, checked } = e.target;
        setFormData({
            ...formData,
            [name]: type === 'checkbox' ? checked : value
        });
    };

    const handleCreate = async (e) => {
        e.preventDefault();
        setFormLoading(true);

        try {
            await api.post('/collections', formData);
            setShowCreateModal(false);
            resetForm();
            fetchCollections();
            fetchStatistics();
        } catch (error) {
            alert('Error creating collection: ' + (error.response?.data?.message || 'Unknown error'));
        } finally {
            setFormLoading(false);
        }
    };

    const handleEdit = async (e) => {
        e.preventDefault();
        setFormLoading(true);

        try {
            await api.put(`/collections/${editingCollection.id}`, formData);
            setShowEditModal(false);
            setEditingCollection(null);
            resetForm();
            fetchCollections();
            fetchStatistics();
        } catch (error) {
            alert('Error updating collection: ' + (error.response?.data?.message || 'Unknown error'));
        } finally {
            setFormLoading(false);
        }
    };

    const handleDelete = async (collectionId) => {
        if (!confirm('Are you sure you want to delete this collection?')) {
            return;
        }

        try {
            await api.delete(`/collections/${collectionId}`);
            fetchCollections();
            fetchStatistics();
        } catch (error) {
            alert('Error deleting collection: ' + (error.response?.data?.message || 'Unknown error'));
        }
    };

    const openEditModal = (collection) => {
        setEditingCollection(collection);
        setFormData({
            name: collection.name,
            description: collection.description || '',
            is_active: collection.is_active
        });
        setShowEditModal(true);
    };

    const resetForm = () => {
        setFormData({
            name: '',
            description: '',
            is_active: true
        });
    };

    const resetBulkForm = () => {
        setBulkFormData({
            is_active: null
        });
    };

    const handleSelectAll = () => {
        if (selectAll) {
            setSelectedCollections([]);
            setSelectAll(false);
        } else {
            setSelectedCollections(collections.map(c => c.id));
            setSelectAll(true);
        }
    };

    const handleSelectCollection = (collectionId) => {
        setSelectedCollections(prev => {
            const newSelected = prev.includes(collectionId)
                ? prev.filter(id => id !== collectionId)
                : [...prev, collectionId];

            setSelectAll(newSelected.length === collections.length);
            return newSelected;
        });
    };

    const handleBulkUpdate = async (e) => {
        e.preventDefault();
        if (selectedCollections.length === 0) return;

        setBulkLoading(true);
        try {
            const updates = {};
            if (bulkFormData.is_active !== null) {
                updates.is_active = bulkFormData.is_active;
            }

            if (Object.keys(updates).length === 0) {
                alert('Please select at least one field to update');
                return;
            }

            await api.patch('/collections/bulk-update', {
                collection_ids: selectedCollections,
                updates: updates
            });

            setShowBulkUpdateModal(false);
            setSelectedCollections([]);
            setSelectAll(false);
            resetBulkForm();
            fetchCollections();
            fetchStatistics();
        } catch (error) {
            alert('Error updating collections: ' + (error.response?.data?.message || 'Unknown error'));
        } finally {
            setBulkLoading(false);
        }
    };

    const handleBulkDelete = async () => {
        if (selectedCollections.length === 0) return;

        if (!confirm(`Are you sure you want to delete ${selectedCollections.length} collections? This action cannot be undone.`)) {
            return;
        }

        setBulkLoading(true);
        try {
            await api.delete('/collections/bulk-delete', {
                data: { collection_ids: selectedCollections }
            });

            setShowBulkDeleteModal(false);
            setSelectedCollections([]);
            setSelectAll(false);
            fetchCollections();
            fetchStatistics();
        } catch (error) {
            alert('Error deleting collections: ' + (error.response?.data?.message || 'Unknown error'));
        } finally {
            setBulkLoading(false);
        }
    };

    const handleManageProducts = async (collection) => {
        setManagingCollection(collection);
        setProductsLoading(true);
        setShowProductsModal(true);
        setProductsPage(1);
        setAvailableProducts([]);

        try {
            // Fetch collection details with products
            const collectionResponse = await api.get(`/collections/${collection.id}`);
            setCollectionProducts(collectionResponse.data.products || []);

            // Fetch first page of available products (for adding to collection)
            const productsResponse = await api.get('/products', {
                params: { page: 1, per_page: 1000 }
            });
            setAvailableProducts(productsResponse.data.data || []);
            setProductsHasMore(productsResponse.data.current_page < productsResponse.data.last_page);
        } catch (error) {
            console.error('Error fetching collection products:', error);
            alert('Error loading collection products: ' + (error.response?.data?.message || 'Unknown error'));
            setShowProductsModal(false);
            setManagingCollection(null);
        } finally {
            setProductsLoading(false);
        }
    };

    const handleLoadMoreProducts = async () => {
        setLoadingMore(true);
        try {
            const nextPage = productsPage + 1;
            const productsResponse = await api.get('/products', {
                params: { page: nextPage, per_page: 1000 }
            });
            setAvailableProducts([...availableProducts, ...(productsResponse.data.data || [])]);
            setProductsPage(nextPage);
            setProductsHasMore(nextPage < productsResponse.data.last_page);
        } catch (error) {
            console.error('Error loading more products:', error);
            alert('Error loading more products: ' + (error.response?.data?.message || 'Unknown error'));
        } finally {
            setLoadingMore(false);
        }
    };

    const handleAddProducts = async (productIds) => {
        if (!managingCollection || productIds.length === 0) return;

        try {
            await api.post('/collections/bulk-add-products', {
                collection_id: managingCollection.id,
                product_ids: productIds
            });

            // Refresh collection products
            const response = await api.get(`/collections/${managingCollection.id}`);
            setCollectionProducts(response.data.products || []);
        } catch (error) {
            alert('Error adding products: ' + (error.response?.data?.message || 'Unknown error'));
        }
    };

    const handleRemoveProducts = async (productIds) => {
        if (!managingCollection || productIds.length === 0) return;

        try {
            await api.post('/collections/bulk-remove-products', {
                collection_id: managingCollection.id,
                product_ids: productIds
            });

            // Refresh collection products
            const response = await api.get(`/collections/${managingCollection.id}`);
            setCollectionProducts(response.data.products || []);
        } catch (error) {
            alert('Error removing products: ' + (error.response?.data?.message || 'Unknown error'));
        }
    };

    const handleUpdateSortOrders = async () => {
        if (!managingCollection) return;

        const sortOrders = collectionProducts.map((product, index) => ({
            product_id: product.id,
            sort_order: product.sort_order || (index + 1)
        }));

        try {
            await api.patch(`/collections/${managingCollection.id}/bulk-update-sort-orders`, {
                sort_orders: sortOrders
            });

            // Refresh collection products to show updated order
            const response = await api.get(`/collections/${managingCollection.id}`);
            setCollectionProducts(response.data.products || []);
        } catch (error) {
            alert('Error updating sort orders: ' + (error.response?.data?.message || 'Unknown error'));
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
                        <h1 className="page-title">Collections</h1>
                        <p className="page-subtitle">Organize your products into collections</p>
                        {selectedCollections.length > 0 && (
                            <div className="mt-2">
                                <small className="text-primary fw-semibold">
                                    {selectedCollections.length} collection{selectedCollections.length !== 1 ? 's' : ''} selected
                                </small>
                            </div>
                        )}
                    </div>
                    <div className="d-flex gap-2">
                        {selectedCollections.length > 0 && (
                            <>
                                <button
                                    className="btn btn-outline-primary"
                                    onClick={() => setShowBulkUpdateModal(true)}
                                >
                                    <i className="bi bi-pencil me-2"></i>Bulk Update
                                </button>
                                <button
                                    className="btn btn-outline-danger"
                                    onClick={() => setShowBulkDeleteModal(true)}
                                >
                                    <i className="bi bi-trash me-2"></i>Bulk Delete
                                </button>
                            </>
                        )}
                        <button
                            className="btn btn-professional-primary"
                            onClick={() => setShowCreateModal(true)}
                        >
                            <i className="bi bi-plus-circle me-2"></i>Create Collection
                        </button>
                    </div>
                </div>
            </div>

            {/* Search and Filters */}
            <div className="card card-professional mb-4">
                <div className="card-body">
                    <div className="row g-3 align-items-end">
                        <div className="col-md-6">
                            <div className="input-group">
                                <span className="input-group-text">
                                    <i className="bi bi-search"></i>
                                </span>
                                <input
                                    type="text"
                                    className="form-control"
                                    placeholder="Search collections..."
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                />
                            </div>
                        </div>
                        <div className="col-md-6">
                            <div className="d-flex align-items-center gap-2">
                                <div className="form-check">
                                    <input
                                        className="form-check-input"
                                        type="checkbox"
                                        id="selectAll"
                                        checked={selectAll}
                                        onChange={handleSelectAll}
                                        disabled={collections.length === 0}
                                    />
                                    <label className="form-check-label fw-semibold" htmlFor="selectAll">
                                        Select All ({collections.length})
                                    </label>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Statistics Cards */}
            {statistics && (
                <div className="row g-3 mb-4">
                    <div className="col-md-3">
                        <div className="card card-professional text-center">
                            <div className="card-body">
                                <div className="fs-2 fw-bold text-primary">{statistics.total_collections}</div>
                                <div className="text-muted small">Total Collections</div>
                            </div>
                        </div>
                    </div>
                    <div className="col-md-3">
                        <div className="card card-professional text-center">
                            <div className="card-body">
                                <div className="fs-2 fw-bold text-success">{statistics.active_collections}</div>
                                <div className="text-muted small">Active Collections</div>
                            </div>
                        </div>
                    </div>
                    <div className="col-md-3">
                        <div className="card card-professional text-center">
                            <div className="card-body">
                                <div className="fs-2 fw-bold text-info">{statistics.total_products_in_collections.toLocaleString()}</div>
                                <div className="text-muted small">Products in Collections</div>
                            </div>
                        </div>
                    </div>
                    <div className="col-md-3">
                        <div className="card card-professional text-center">
                            <div className="card-body">
                                <div className="fs-2 fw-bold text-warning">{statistics.average_products_per_collection}</div>
                                <div className="text-muted small">Avg Products/Collection</div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Largest Collection Info */}
            {statistics && statistics.largest_collection && statistics.largest_collection.name && (
                <div className="alert alert-info mb-4">
                    <i className="bi bi-trophy-fill me-2"></i>
                    <strong>Largest Collection:</strong> "{statistics.largest_collection.name}" with {statistics.largest_collection.product_count} products
                </div>
            )}

            {/* Collections List */}
            <div className="card card-professional mb-professional">
                <div className="card-body p-0">
                    {collections.length === 0 ? (
                        <div className="text-center py-5 text-muted">
                            <i className="bi bi-collection fs-1 text-muted mb-3"></i>
                            <h5 className="mb-2">No collections found</h5>
                            <p className="mb-3">Create your first collection to organize your products.</p>
                            <button
                                className="btn btn-professional-primary"
                                onClick={() => setShowCreateModal(true)}
                            >
                                <i className="bi bi-plus-circle me-2"></i>Create Your First Collection
                            </button>
                        </div>
                    ) : (
                        <div className="list-group list-group-flush">
                            {collections.map((collection) => (
                                <div key={collection.id} className="list-group-item px-4 py-3">
                                    <div className="row align-items-center">
                                        <div className="col-auto">
                                            <div className="form-check">
                                                <input
                                                    className="form-check-input"
                                                    type="checkbox"
                                                    id={`collection-${collection.id}`}
                                                    checked={selectedCollections.includes(collection.id)}
                                                    onChange={() => handleSelectCollection(collection.id)}
                                                />
                                            </div>
                                        </div>
                                        <div className="col-md-3">
                                            <h6 className="mb-1 fw-semibold text-dark">{collection.name}</h6>
                                            {collection.description && (
                                                <p className="mb-1 text-muted small">{collection.description}</p>
                                            )}
                                        </div>
                                        <div className="col-md-2 text-center">
                                            <span className={`badge ${collection.is_active ? 'bg-success' : 'bg-danger'}`}>
                                                {collection.is_active ? 'Active' : 'Inactive'}
                                            </span>
                                        </div>
                                        <div className="col-md-4 text-center">
                                            <small className="text-muted">
                                                {collection.products_count || 0} products
                                            </small>
                                        </div>
                                        <div className="col-md-2 text-end">
                                            <div className="btn-group" role="group">
                                                <button
                                                    className="btn btn-sm btn-outline-primary"
                                                    onClick={() => openEditModal(collection)}
                                                    title="Edit Collection"
                                                >
                                                    <i className="bi bi-pencil"></i>
                                                </button>
                                                <button
                                                    className="btn btn-sm btn-outline-success"
                                                    onClick={() => handleManageProducts(collection)}
                                                    title="Manage Products"
                                                >
                                                    <i className="bi bi-collection"></i>
                                                </button>
                                                <button
                                                    className="btn btn-sm btn-outline-danger"
                                                    onClick={() => handleDelete(collection.id)}
                                                    title="Delete Collection"
                                                >
                                                    <i className="bi bi-trash"></i>
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
                <nav aria-label="Collections pagination" className="d-flex justify-content-center">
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

            {/* Create Collection Modal */}
            {showCreateModal && (
                <div className="modal show d-block" tabIndex="-1">
                    <div className="modal-dialog modal-lg">
                        <div className="modal-content">
                            <div className="modal-header">
                                <h5 className="modal-title">Create New Collection</h5>
                                <button
                                    type="button"
                                    className="btn-close"
                                    onClick={() => {
                                        setShowCreateModal(false);
                                        resetForm();
                                    }}
                                ></button>
                            </div>
                            <form onSubmit={handleCreate}>
                                <div className="modal-body">
                                    <div className="row g-3">
                                        <div className="col-12">
                                            <label htmlFor="name" className="form-label fw-semibold">Collection Name *</label>
                                            <input
                                                type="text"
                                                className="form-control"
                                                id="name"
                                                name="name"
                                                value={formData.name}
                                                onChange={handleFormChange}
                                                required
                                            />
                                        </div>
                                        <div className="col-12">
                                            <label htmlFor="description" className="form-label fw-semibold">Description</label>
                                            <textarea
                                                className="form-control"
                                                id="description"
                                                name="description"
                                                rows="3"
                                                value={formData.description}
                                                onChange={handleFormChange}
                                            ></textarea>
                                        </div>
                                        <div className="col-12">
                                            <div className="form-check">
                                                <input
                                                    className="form-check-input"
                                                    type="checkbox"
                                                    id="is_active"
                                                    name="is_active"
                                                    checked={formData.is_active}
                                                    onChange={handleFormChange}
                                                />
                                                <label className="form-check-label fw-semibold" htmlFor="is_active">
                                                    Active Collection
                                                </label>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                                <div className="modal-footer">
                                    <button
                                        type="button"
                                        className="btn btn-secondary"
                                        onClick={() => {
                                            setShowCreateModal(false);
                                            resetForm();
                                        }}
                                    >
                                        Cancel
                                    </button>
                                    <button type="submit" className="btn btn-professional-primary" disabled={formLoading}>
                                        {formLoading ? (
                                            <>
                                                <span className="spinner-border spinner-border-sm me-2" role="status"></span>
                                                Creating...
                                            </>
                                        ) : (
                                            <>
                                                <i className="bi bi-plus-circle me-2"></i>
                                                Create Collection
                                            </>
                                        )}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                </div>
            )}

            {/* Edit Collection Modal */}
            {showEditModal && (
                <div className="modal show d-block" tabIndex="-1">
                    <div className="modal-dialog modal-lg">
                        <div className="modal-content">
                            <div className="modal-header">
                                <h5 className="modal-title">Edit Collection</h5>
                                <button
                                    type="button"
                                    className="btn-close"
                                    onClick={() => {
                                        setShowEditModal(false);
                                        setEditingCollection(null);
                                        resetForm();
                                    }}
                                ></button>
                            </div>
                            <form onSubmit={handleEdit}>
                                <div className="modal-body">
                                    <div className="row g-3">
                                        <div className="col-12">
                                            <label htmlFor="edit_name" className="form-label fw-semibold">Collection Name *</label>
                                            <input
                                                type="text"
                                                className="form-control"
                                                id="edit_name"
                                                name="name"
                                                value={formData.name}
                                                onChange={handleFormChange}
                                                required
                                            />
                                        </div>
                                        <div className="col-12">
                                            <label htmlFor="edit_description" className="form-label fw-semibold">Description</label>
                                            <textarea
                                                className="form-control"
                                                id="edit_description"
                                                name="description"
                                                rows="3"
                                                value={formData.description}
                                                onChange={handleFormChange}
                                            ></textarea>
                                        </div>
                                        <div className="col-12">
                                            <div className="form-check">
                                                <input
                                                    className="form-check-input"
                                                    type="checkbox"
                                                    id="edit_is_active"
                                                    name="is_active"
                                                    checked={formData.is_active}
                                                    onChange={handleFormChange}
                                                />
                                                <label className="form-check-label fw-semibold" htmlFor="edit_is_active">
                                                    Active Collection
                                                </label>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                                <div className="modal-footer">
                                    <button
                                        type="button"
                                        className="btn btn-secondary"
                                        onClick={() => {
                                            setShowEditModal(false);
                                            setEditingCollection(null);
                                            resetForm();
                                        }}
                                    >
                                        Cancel
                                    </button>
                                    <button type="submit" className="btn btn-professional-primary" disabled={formLoading}>
                                        {formLoading ? (
                                            <>
                                                <span className="spinner-border spinner-border-sm me-2" role="status"></span>
                                                Updating...
                                            </>
                                        ) : (
                                            <>
                                                <i className="bi bi-check-circle me-2"></i>
                                                Update Collection
                                            </>
                                        )}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                </div>
            )}

            {/* Bulk Update Modal */}
            {showBulkUpdateModal && (
                <div className="modal show d-block" tabIndex="-1">
                    <div className="modal-dialog modal-lg">
                        <div className="modal-content">
                            <div className="modal-header">
                                <h5 className="modal-title">Bulk Update Collections</h5>
                                <button
                                    type="button"
                                    className="btn-close"
                                    onClick={() => {
                                        setShowBulkUpdateModal(false);
                                        resetBulkForm();
                                    }}
                                ></button>
                            </div>
                            <form onSubmit={handleBulkUpdate}>
                                <div className="modal-body">
                                    <div className="alert alert-info">
                                        <strong>{selectedCollections.length} collections selected</strong>
                                        <br />
                                        Choose which fields to update. Leave fields empty to keep current values.
                                    </div>
                                    <div className="row g-3">
                                        <div className="col-md-12">
                                            <label className="form-label fw-semibold">Active Status</label>
                                            <select
                                                className="form-select"
                                                value={bulkFormData.is_active === null ? '' : bulkFormData.is_active.toString()}
                                                onChange={(e) => setBulkFormData({
                                                    ...bulkFormData,
                                                    is_active: e.target.value === '' ? null : e.target.value === 'true'
                                                })}
                                            >
                                                <option value="">Keep current</option>
                                                <option value="true">Set as Active</option>
                                                <option value="false">Set as Inactive</option>
                                            </select>
                                        </div>
                                    </div>
                                </div>
                                <div className="modal-footer">
                                    <button
                                        type="button"
                                        className="btn btn-secondary"
                                        onClick={() => {
                                            setShowBulkUpdateModal(false);
                                            resetBulkForm();
                                        }}
                                    >
                                        Cancel
                                    </button>
                                    <button type="submit" className="btn btn-professional-primary" disabled={bulkLoading}>
                                        {bulkLoading ? (
                                            <>
                                                <span className="spinner-border spinner-border-sm me-2" role="status"></span>
                                                Updating...
                                            </>
                                        ) : (
                                            <>
                                                <i className="bi bi-check-circle me-2"></i>
                                                Update Collections
                                            </>
                                        )}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                </div>
            )}

            {/* Bulk Delete Modal */}
            {showBulkDeleteModal && (
                <div className="modal show d-block" tabIndex="-1">
                    <div className="modal-dialog">
                        <div className="modal-content">
                            <div className="modal-header">
                                <h5 className="modal-title">Bulk Delete Collections</h5>
                                <button
                                    type="button"
                                    className="btn-close"
                                    onClick={() => setShowBulkDeleteModal(false)}
                                ></button>
                            </div>
                            <div className="modal-body">
                                <div className="alert alert-danger">
                                    <strong>Warning: This action cannot be undone!</strong>
                                </div>
                                <p>Are you sure you want to delete <strong>{selectedCollections.length} collections</strong>?</p>
                                <p className="text-muted small">
                                    This will permanently delete the collections and remove all product associations.
                                </p>
                            </div>
                            <div className="modal-footer">
                                <button
                                    type="button"
                                    className="btn btn-secondary"
                                    onClick={() => setShowBulkDeleteModal(false)}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    className="btn btn-danger"
                                    onClick={handleBulkDelete}
                                    disabled={bulkLoading}
                                >
                                    {bulkLoading ? (
                                        <>
                                            <span className="spinner-border spinner-border-sm me-2" role="status"></span>
                                            Deleting...
                                        </>
                                    ) : (
                                        <>
                                            <i className="bi bi-trash me-2"></i>
                                            Delete Collections
                                        </>
                                    )}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Manage Products Modal */}
            {showProductsModal && managingCollection && (
                <div className="modal show d-block" tabIndex="-1">
                    <div className="modal-dialog modal-xl">
                        <div className="modal-content">
                            <div className="modal-header">
                                <h5 className="modal-title">
                                    Manage Products - {managingCollection.name}
                                </h5>
                                <button
                                    type="button"
                                    className="btn-close"
                                    onClick={() => {
                                        setShowProductsModal(false);
                                        setManagingCollection(null);
                                        setCollectionProducts([]);
                                        setAvailableProducts([]);
                                    }}
                                ></button>
                            </div>
                            <div className="modal-body">
                                {productsLoading ? (
                                    <div className="text-center py-4">
                                        <div className="spinner-border text-primary" role="status">
                                            <span className="visually-hidden">Loading...</span>
                                        </div>
                                        <div className="mt-2">Loading products...</div>
                                    </div>
                                ) : (
                                    <div className="row">
                                        {/* Remove Products */}
                                        <div className="col-md-6">
                                            <h6 className="fw-semibold mb-3">Remove Products</h6>
                                            {collectionProducts.length === 0 ? (
                                                <div className="text-center text-muted py-4">
                                                    <i className="bi bi-collection fs-2 mb-2"></i>
                                                    <p>No products in this collection</p>
                                                </div>
                                            ) : (
                                                <div className="mb-3">
                                                    <select
                                                        className="form-select"
                                                        multiple
                                                        style={{ height: '300px' }}
                                                        onChange={(e) => {
                                                            const selectedOptions = Array.from(e.target.selectedOptions);
                                                            if (selectedOptions.length > 0) {
                                                                const productIds = selectedOptions.map(option => parseInt(option.value));
                                                                handleRemoveProducts(productIds);
                                                                // Clear selection
                                                                e.target.selectedIndex = -1;
                                                            }
                                                        }}
                                                    >
                                                        {collectionProducts.map((product) => (
                                                            <option key={product.id} value={product.id}>
                                                                {product.name} - {product.sku} (${product.price})
                                                            </option>
                                                        ))}
                                                    </select>
                                                </div>
                                            )}
                                            <small className="text-muted">
                                                Select products to remove them from this collection. Use Ctrl/Cmd+click for multiple or drag to select.
                                            </small>
                                        </div>

                                        {/* Add Products */}
                                        <div className="col-md-6">
                                            <h6 className="fw-semibold mb-3">Add Products</h6>
                                            <div className="mb-3">
                                                <select
                                                    className="form-select"
                                                    multiple
                                                    style={{ height: '300px' }}
                                                    onChange={(e) => {
                                                        const selectedOptions = Array.from(e.target.selectedOptions);
                                                        if (selectedOptions.length > 0) {
                                                            const productIds = selectedOptions.map(option => parseInt(option.value));
                                                            handleAddProducts(productIds);
                                                            // Clear selection
                                                            e.target.selectedIndex = -1;
                                                        }
                                                    }}
                                                >
                                                    {availableProducts
                                                        .filter(product => !collectionProducts.some(cp => cp.id === product.id))
                                                        .map((product) => (
                                                            <option key={product.id} value={product.id}>
                                                                {product.name} - {product.sku} (${product.price})
                                                            </option>
                                                        ))}
                                                </select>
                                            </div>
                                            <small className="text-muted d-block mb-2">
                                                Select products from the list above to add them to this collection.
                                            </small>
                                            {productsHasMore && (
                                                <button
                                                    type="button"
                                                    className="btn btn-sm btn-outline-primary"
                                                    onClick={handleLoadMoreProducts}
                                                    disabled={loadingMore}
                                                >
                                                    {loadingMore ? (
                                                        <>
                                                            <span className="spinner-border spinner-border-sm me-2" role="status"></span>
                                                            Loading...
                                                        </>
                                                    ) : (
                                                        <>
                                                            <i className="bi bi-arrow-down me-2"></i>
                                                            Load More Products
                                                        </>
                                                    )}
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </div>
                            <div className="modal-footer">
                                <button
                                    type="button"
                                    className="btn btn-secondary"
                                    onClick={() => {
                                        setShowProductsModal(false);
                                        setManagingCollection(null);
                                        setCollectionProducts([]);
                                        setAvailableProducts([]);
                                        setProductsPage(1);
                                        setProductsHasMore(false);
                                    }}
                                >
                                    Close
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal Backdrop */}
            {(showCreateModal || showEditModal || showBulkUpdateModal || showBulkDeleteModal || showProductsModal) && (
                <div
                    className="modal-backdrop show"
                    onClick={() => {
                        setShowCreateModal(false);
                        setShowEditModal(false);
                        setShowBulkUpdateModal(false);
                        setShowBulkDeleteModal(false);
                        setShowProductsModal(false);
                        setEditingCollection(null);
                        setManagingCollection(null);
                        setCollectionProducts([]);
                        setAvailableProducts([]);
                        resetForm();
                        resetBulkForm();
                    }}
                ></div>
            )}
        </div>
    );
}

export default Collections;
