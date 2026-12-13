"use client";

import { errorMessage } from '@/lib/error-message';
import { useState, useEffect } from "react";
import { authClient } from "@/lib/auth-client";
import Image from "next/image";

type User = {
  id: string;
  name: string;
  email: string;
  role: string | null;
  status?: string | null;
  banned: boolean | null;
  banReason: string | null;
  createdAt: Date;
  image?: string | null;
};

export default function AdminUsersPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newUserName, setNewUserName] = useState("");
  const [newUserEmail, setNewUserEmail] = useState("");
  const [newUserRole, setNewUserRole] = useState("PATIENT");
  const [creatingUser, setCreatingUser] = useState(false);

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const { data, error } = await authClient.admin.listUsers({
        query: {
          limit: 100,
        },
      });
      if (error) throw error;
      setUsers((data?.users ?? []) as User[]);
    } catch (err) {
      setError(errorMessage(err, "Failed to fetch users"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const pending = setTimeout(fetchUsers, 0);
    return () => clearTimeout(pending);
  }, []);

  const handleRoleChange = async (userId: string, newRole: string) => {
    try {
      const { error } = await authClient.admin.setRole({
        userId,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        role: newRole as any,
      });
      if (error) throw error;
      fetchUsers();
    } catch (err) {
      alert("Failed to change role: " + errorMessage(err, 'Please try again.'));
    }
  };

  const handleBanToggle = async (user: User) => {
    try {
      if (user.banned) {
        const { error } = await authClient.admin.unbanUser({
          userId: user.id,
        });
        if (error) throw error;
      } else {
        const reason = prompt("Enter ban reason:");
        if (reason === null) return;
        const { error } = await authClient.admin.banUser({
          userId: user.id,
          banReason: reason,
        });
        if (error) throw error;
      }
      fetchUsers();
    } catch (err) {
      alert("Failed to toggle ban status: " + errorMessage(err, 'Please try again.'));
    }
  };

  const handleDelete = async (userId: string) => {
    if (!confirm("Are you sure you want to delete this user? This cannot be undone.")) return;
    try {
      const { error } = await authClient.admin.removeUser({
        userId,
      });
      if (error) throw error;
      fetchUsers();
    } catch (err) {
      alert("Failed to delete user: " + errorMessage(err, 'Please try again.'));
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingUser(true);
    try {
      const res = await fetch("/api/admin/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newUserName,
          email: newUserEmail,
          role: newUserRole,
        }),
      });
      
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to invite user");
      
      if (data.demoLink) window.prompt('Copy this synthetic demo invitation link', data.demoLink);
      else alert(`Invitation sent successfully to ${newUserEmail}!`);
      setIsCreateModalOpen(false);
      setNewUserName("");
      setNewUserEmail("");
      setNewUserRole("PATIENT");
      fetchUsers();
    } catch (err) {
      alert(errorMessage(err, 'Please try again.'));
    } finally {
      setCreatingUser(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-gray-500">Loading users...</div>;
  }

  if (error) {
    return <div className="p-8 text-center text-red-500">{error}</div>;
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="flex justify-between items-center mb-8">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white">User Management</h1>
          <p className="text-gray-600 dark:text-gray-400 mt-2">Manage roles, access, and accounts.</p>
        </div>
        <button
          onClick={() => setIsCreateModalOpen(true)}
          className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-medium shadow-sm transition-colors"
        >
          + Add User
        </button>
      </div>

      <div className="bg-white dark:bg-gray-800 shadow-sm rounded-lg border border-gray-200 dark:border-gray-700 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left text-gray-500 dark:text-gray-400">
            <thead className="text-xs text-gray-700 uppercase bg-gray-50 dark:bg-gray-700 dark:text-gray-300">
              <tr>
                <th scope="col" className="px-6 py-4">User</th>
                <th scope="col" className="px-6 py-4">Role</th>
                <th scope="col" className="px-6 py-4">Status</th>
                <th scope="col" className="px-6 py-4">Joined</th>
                <th scope="col" className="px-6 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id} className="bg-white dark:bg-gray-800 border-b dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      {user.image ? (
                        <Image unoptimized width={40} height={40} src={user.image} alt={user.name} className="w-10 h-10 rounded-full object-cover" />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center font-bold text-lg">
                          {user.name.charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div>
                        <div className="font-semibold text-gray-900 dark:text-white">{user.name}</div>
                        <div className="text-xs text-gray-500 dark:text-gray-400">{user.email}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <select
                      value={user.role || "PATIENT"}
                      onChange={(e) => handleRoleChange(user.id, e.target.value)}
                      className="bg-gray-50 border border-gray-300 text-gray-900 text-sm rounded-lg focus:ring-blue-500 focus:border-blue-500 block w-full p-2 dark:bg-gray-700 dark:border-gray-600 dark:placeholder-gray-400 dark:text-white"
                    >
                      <option value="PATIENT">PATIENT</option>
                      <option value="RECEPTIONIST">RECEPTIONIST</option>
                      <option value="DOCTOR">DOCTOR</option>
                      <option value="NURSE">NURSE</option>
                      <option value="PHARMACIST">PHARMACIST</option>
                  <option value="RADIOLOGIST">RADIOLOGIST</option>
                  <option value="RADIOLOGY_TECHNICIAN">RADIOLOGY_TECHNICIAN</option>
                      <option value="LAB_TECHNICIAN">LAB_TECHNICIAN</option>
                      <option value="user">USER</option>
                    </select>
                  </td>
                  <td className="px-6 py-4">
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-medium ${
                        user.status === "ACTIVE"
                          ? "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400"
                          : user.status === "INVITED"
                          ? "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400"
                          : "bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300"
                      }`}
                    >
                      {user.status || "ACTIVE"}
                    </span>
                    {user.banned && (
                      <div className="mt-1">
                        <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400">
                          Banned
                        </span>
                      </div>
                    )}
                  </td>
                  <td className="px-6 py-4">
                    {new Date(user.createdAt).toLocaleDateString()}
                  </td>
                  <td className="px-6 py-4 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        onClick={() => handleBanToggle(user)}
                        className={`font-medium text-sm hover:underline ${
                          user.banned ? "text-green-600 dark:text-green-400" : "text-orange-600 dark:text-orange-400"
                        }`}
                      >
                        {user.banned ? "Unban" : "Ban"}
                      </button>
                      <button
                        onClick={() => handleDelete(user.id)}
                        className="font-medium text-red-600 dark:text-red-400 hover:underline text-sm ml-2"
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {users.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-gray-500">
                    No users found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Create New User</h3>
              <button onClick={() => setIsCreateModalOpen(false)} className="text-gray-500 hover:text-gray-700 dark:hover:text-gray-300">
                &times;
              </button>
            </div>
            <form onSubmit={handleCreateUser} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Full Name</label>
                <input required type="text" value={newUserName} onChange={e => setNewUserName(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg dark:border-gray-600 dark:bg-gray-700 dark:text-white" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Email</label>
                <input required type="email" value={newUserEmail} onChange={e => setNewUserEmail(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg dark:border-gray-600 dark:bg-gray-700 dark:text-white" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Role</label>
                <select value={newUserRole} onChange={e => setNewUserRole(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg dark:border-gray-600 dark:bg-gray-700 dark:text-white">
                  <option value="PATIENT">PATIENT</option>
                  <option value="RECEPTIONIST">RECEPTIONIST</option>
                  <option value="DOCTOR">DOCTOR</option>
                  <option value="NURSE">NURSE</option>
                  <option value="PHARMACIST">PHARMACIST</option>
                  <option value="RADIOLOGIST">RADIOLOGIST</option>
                  <option value="RADIOLOGY_TECHNICIAN">RADIOLOGY_TECHNICIAN</option>
                  <option value="LAB_TECHNICIAN">LAB_TECHNICIAN</option>
                  <option value="user">USER</option>
                </select>
              </div>
              <div className="pt-4 flex justify-end gap-3">
                <button type="button" onClick={() => setIsCreateModalOpen(false)} className="px-4 py-2 text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-lg dark:text-gray-300 dark:bg-gray-700 dark:hover:bg-gray-600 transition-colors">
                  Cancel
                </button>
                <button type="submit" disabled={creatingUser} className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg disabled:opacity-50 transition-colors">
                  {creatingUser ? "Sending Invite..." : "Send Invite"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
