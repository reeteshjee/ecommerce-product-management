import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Products from './pages/Products';
import Collections from './pages/Collections';
import ImportJobs from './pages/ImportJobs';
import Layout from './components/Layout';
import PrivateRoute from './components/PrivateRoute';

function App() {
    return (
        <AuthProvider>
            <Router>
                <Routes>
                    <Route path="/login" element={<Login />} />
                    <Route path="/" element={
                        <PrivateRoute>
                            <Layout>
                                <Dashboard />
                            </Layout>
                        </PrivateRoute>
                    } />
                    <Route path="/products" element={
                        <PrivateRoute>
                            <Layout>
                                <Products />
                            </Layout>
                        </PrivateRoute>
                    } />
                    <Route path="/collections" element={
                        <PrivateRoute>
                            <Layout>
                                <Collections />
                            </Layout>
                        </PrivateRoute>
                    } />
                    <Route path="/imports" element={
                        <PrivateRoute>
                            <Layout>
                                <ImportJobs />
                            </Layout>
                        </PrivateRoute>
                    } />
                </Routes>
            </Router>
        </AuthProvider>
    );
}

export default App;
