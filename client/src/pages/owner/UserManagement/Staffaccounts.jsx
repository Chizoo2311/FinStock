import React, { useState } from 'react';
import { Search, Plus, MoreVertical, Edit, Key, Shield, Trash2, UserPlus, Users as UsersIcon, UserCheck, Clock } from 'lucide-react';
import '../CSS/Staffaccounts.css';
import { SEARCH_MAX_LENGTH, sanitizeSearchInput } from '../../../utils/searchValidation';


const StaffAccounts = () => {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeMenu, setActiveMenu] = useState(null);

  const staffData = [
    {
      id: 1,
      name: 'Admin User',
      email: 'admin@finstock.ph',
      username: 'admin',
      role: 'Admin',
      roleColor: '#ef4444',
      permissions: 'all',
      status: 'active',
      lastLogin: 'Jan 15, 2024, 04:00 PM',
      avatar: 'AU'
    },
    {
      id: 2,
      name: 'Juan Reyes',
      email: 'juan.reyes@finstock.ph',
      username: 'jreyes',
      role: 'Manager',
      roleColor: '#1e3a5f',
      permissions: ['inventory', 'sales', '+2'],
      status: 'active',
      lastLogin: 'Jan 15, 2024, 03:45 PM',
      avatar: 'JR'
    },
    {
      id: 3,
      name: 'Maria Santos',
      email: 'maria.santos@finstock.ph',
      username: 'msantos',
      role: 'Cashier',
      roleColor: '#10b981',
      permissions: ['sales'],
      status: 'active',
      lastLogin: 'Jan 15, 2024, 02:30 PM',
      avatar: 'MS'
    },
    {
      id: 4,
      name: 'Ana Garcia',
      email: 'ana.garcia@finstock.ph',
      username: 'agarcia',
      role: 'Cashier',
      roleColor: '#10b981',
      permissions: ['sales'],
      status: 'active',
      lastLogin: 'Jan 15, 2024, 04:15 PM',
      avatar: 'AG'
    },
    {
      id: 5,
      name: 'Pedro Cruz',
      email: 'pedro.cruz@finstock.ph',
      username: 'pcruz',
      role: 'Inventory',
      roleColor: '#facc15',
      permissions: ['inventory', 'suppliers'],
      status: 'inactive',
      lastLogin: 'Jan 10, 2024, 10:00 PM',
      avatar: 'PC'
    }
  ];

  const stats = [
    { icon: UsersIcon, label: 'Total Staff', value: '5', color: '#64748b' },
    { icon: UserCheck, label: 'Active', value: '4', color: '#10b981' },
    { icon: Shield, label: 'Admins', value: '1', color: '#ef4444' },
    { icon: Clock, label: 'Inactive', value: '1', color: '#facc15' }
  ];

  const filteredStaff = staffData.filter(staff =>
    staff.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    staff.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
    staff.username.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleMenuToggle = (staffId) => {
    setActiveMenu(activeMenu === staffId ? null : staffId);
  };

  return (
    <div className="staff-accounts-container">
      {/* Header Section */}
      <div className="staff-header">
        <div className="header-content">
          <h1 className="staff-title">Staff Accounts</h1>
          <p className="staff-subtitle">Manage user accounts and access control</p>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="staff-stats-grid">
        {stats.map((stat, index) => {
          const Icon = stat.icon;
          return (
            <div key={index} className="staff-stat-card">
              <div className="stat-icon-wrapper" style={{ backgroundColor: `${stat.color}20` }}>
                <Icon size={24} color={stat.color} />
              </div>
              <div className="stat-content">
                <div className="stat-value">{stat.value}</div>
                <div className="stat-label">{stat.label}</div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Controls Bar */}
      <div className="staff-controls">
        <div className="search-box">
          <Search size={18} color="#94a3b8" />
          <input
            type="text"
            placeholder="Search staff..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(sanitizeSearchInput(e.target.value))}
            className="search-input"
            maxLength={SEARCH_MAX_LENGTH}
          />
        </div>
        <button className="add-staff-btn">
          <Plus size={18} />
          Add Staff
        </button>
      </div>

      {/* Staff Table */}
      <div className="staff-table-container">
        <table className="staff-table">
          <thead>
            <tr>
              <th>Staff Member</th>
              <th>Username</th>
              <th>Role</th>
              <th>Permissions</th>
              <th>Status</th>
              <th>Last Login</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {filteredStaff.map((staff) => (
              <tr key={staff.id} className="staff-row">
                <td>
                  <div className="staff-member">
                    <div className="staff-avatar">{staff.avatar}</div>
                    <div className="staff-info">
                      <div className="staff-name">{staff.name}</div>
                      <div className="staff-email">{staff.email}</div>
                    </div>
                  </div>
                </td>
                <td>
                  <span className="staff-username">{staff.username}</span>
                </td>
                <td>
                  <span className="staff-role-badge" style={{ 
                    backgroundColor: `${staff.roleColor}15`,
                    color: staff.roleColor 
                  }}>
                    {staff.role}
                  </span>
                </td>
                <td>
                  <div className="permissions-container">
                    {Array.isArray(staff.permissions) ? (
                      staff.permissions.map((perm, idx) => (
                        <span key={idx} className="permission-tag">
                          {perm}
                        </span>
                      ))
                    ) : (
                      <span className="permission-tag all">{staff.permissions}</span>
                    )}
                  </div>
                </td>
                <td>
                  <span className={`status-badge ${staff.status}`}>
                    {staff.status}
                  </span>
                </td>
                <td>
                  <span className="last-login">{staff.lastLogin}</span>
                </td>
                <td>
                  <div className="action-menu-wrapper">
                    <button 
                      className="action-menu-btn"
                      onClick={() => handleMenuToggle(staff.id)}
                    >
                      <MoreVertical size={18} />
                    </button>
                    {activeMenu === staff.id && (
                      <div className="action-dropdown">
                        <button className="action-item">
                          <Edit size={16} />
                          <span>Edit</span>
                        </button>
                        <button className="action-item">
                          <Key size={16} />
                          <span>Reset Password</span>
                        </button>
                        <button className="action-item">
                          <Shield size={16} />
                          <span>Manage Permissions</span>
                        </button>
                        <button className="action-item danger">
                          <Trash2 size={16} />
                          <span>Deactivate</span>
                        </button>
                      </div>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default StaffAccounts;
