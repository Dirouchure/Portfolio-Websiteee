import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../../config/api';
import './Login.css';

function Login() {
  const [credentials, setCredentials] = useState(() => ({
    username: 'admin',
    password: '',
  }));
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const handleChange = (e) => {
    setCredentials({
      ...credentials,
      [e.target.name]: e.target.value
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!credentials.username || !credentials.password) {
      setError('Please enter both username and password');
      return;
    }

    try {
      const response = await api.post('/auth/login', credentials);
      localStorage.setItem('token', response.data.token);
      localStorage.setItem('user', JSON.stringify(response.data.user));
      localStorage.removeItem('admin_password');
      navigate('/admin/dashboard');
    } catch (error) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      localStorage.removeItem('admin_password');
      const errorMessage = error.response?.data?.message || 'Unable to reach the backend. Start it and try again.';
      setError(errorMessage);
    }
  };

  return (
    <div className="login-page">
      <div className="login-container">
        <h1>Admin Login</h1>
        <p>Welcome back! Please login to continue.</p>
        <form onSubmit={handleSubmit} className="login-form">
          <div className="form-group">
            <input
              type="text"
              name="username"
              placeholder=" "
              value={credentials.username}
              onChange={handleChange}
              required
            />
            <label>Username</label>
          </div>

          <div className="form-group">
            <input
              type="password"
              name="password"
              placeholder=" "
              value={credentials.password}
              onChange={handleChange}
              required
            />
            <label>Password</label>
          </div>

          {error && <p className="error-message">{error}</p>}

          <button type="submit" className="btn btn-primary">Login</button>
        </form>
        
        <div className="back-to-home">
          <Link to="/">← Back to Portfolio</Link>
        </div>
      </div>
    </div>
  );
}

export default Login;
