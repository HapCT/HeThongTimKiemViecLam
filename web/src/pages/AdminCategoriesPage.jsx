import React, { useState, useEffect } from 'react';
import {
  Table,
  Button,
  Input,
  Modal,
  Form,
  Space,
  Popconfirm,
  message
} from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined } from '@ant-design/icons';
import api from '../api/client';
import PageHeader from '../components/ui/PageHeader';
import EmptyState from '../components/ui/EmptyState';
import './AdminCategoriesPage.css';

export default function AdminCategoriesPage() {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [form] = Form.useForm();

  useEffect(() => {
    fetchCategories();
  }, []);

  async function fetchCategories() {
    setLoading(true);
    try {
      const res = await api.get('/categories');
      if (res?.data) {
        setCategories(res.data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  const openCreateModal = () => {
    setEditingCategory(null);
    form.resetFields();
    setModalOpen(true);
  };

  const openEditModal = (cat) => {
    setEditingCategory(cat);
    form.setFieldsValue({ name: cat.name });
    setModalOpen(true);
  };

  const handleFinish = async (values) => {
    setSubmitting(true);
    try {
      if (editingCategory) {
        await api.put(`/categories/${editingCategory.id}`, values);
        message.success('Cập nhật ngành nghề thành công');
      } else {
        await api.post('/categories', values);
        message.success('Thêm mới ngành nghề thành công');
      }
      setModalOpen(false);
      fetchCategories();
    } catch (err) {
      message.error(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id) => {
    try {
      await api.delete(`/categories/${id}`);
      message.success('Đã xoá ngành nghề');
      fetchCategories();
    } catch (err) {
      message.error(err.message);
    }
  };

  const columns = [
    {
      title: 'Mã',
      dataIndex: 'id',
      key: 'id',
      width: 72,
      render: (id) => <span className="acat__id">{id}</span>
    },
    {
      title: 'Tên ngành nghề',
      dataIndex: 'name',
      key: 'name',
      render: (text) => <span className="acat__name">{text}</span>
    },
    {
      title: 'Tin đang mở',
      dataIndex: 'job_count',
      key: 'job_count',
      render: (count) => <span className="acat__count">{count || 0} tin</span>
    },
    {
      title: 'Thao tác',
      key: 'actions',
      width: 120,
      render: (_, record) => (
        <Space size={6}>
          <Button
            size="small"
            icon={<EditOutlined />}
            onClick={() => openEditModal(record)}
            aria-label="Sửa ngành nghề"
          />
          <Popconfirm
            title="Xoá ngành nghề này?"
            description="Các tin thuộc ngành này sẽ chuyển về Chưa phân loại."
            onConfirm={() => handleDelete(record.id)}
            okText="Xoá ngành"
            cancelText="Huỷ"
            okButtonProps={{ danger: true }}
          >
            <Button size="small" danger icon={<DeleteOutlined />} aria-label="Xoá ngành nghề" />
          </Popconfirm>
        </Space>
      )
    }
  ];

  return (
    <div className="acat">
      <div className="app-container">
        <PageHeader
          title="Ngành nghề"
          description="Danh mục lĩnh vực việc làm và thực tập dùng để phân loại tin tuyển dụng."
          actions={
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreateModal}>
              Thêm ngành nghề
            </Button>
          }
        />

        <section className="panel acat__panel">
          <Table
            columns={columns}
            dataSource={categories}
            rowKey="id"
            loading={loading}
            size="middle"
            pagination={false}
            scroll={{ x: 'max-content' }}
            locale={{
              emptyText: (
                <EmptyState
                  title="Chưa có ngành nghề nào"
                  description="Thêm ngành nghề để doanh nghiệp chọn khi đăng tin."
                  action={
                    <Button type="primary" icon={<PlusOutlined />} onClick={openCreateModal}>
                      Thêm ngành nghề
                    </Button>
                  }
                />
              )
            }}
          />
        </section>
      </div>

      <Modal
        open={modalOpen}
        title={editingCategory ? 'Sửa ngành nghề' : 'Thêm ngành nghề'}
        onCancel={() => setModalOpen(false)}
        footer={null}
      >
        <Form form={form} layout="vertical" onFinish={handleFinish} className="acat__form">
          <Form.Item
            name="name"
            label="Tên ngành nghề"
            rules={[{ required: true, message: 'Vui lòng nhập tên ngành nghề' }]}
          >
            <Input placeholder="VD: Trí tuệ nhân tạo (AI), An toàn thông tin..." />
          </Form.Item>

          <div className="acat__form-actions">
            <Button onClick={() => setModalOpen(false)}>Huỷ</Button>
            <Button type="primary" htmlType="submit" loading={submitting}>
              {editingCategory ? 'Lưu thay đổi' : 'Thêm ngành nghề'}
            </Button>
          </div>
        </Form>
      </Modal>
    </div>
  );
}
