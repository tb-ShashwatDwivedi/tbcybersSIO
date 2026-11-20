import React, { useEffect } from 'react';
import { X } from 'lucide-react';

export default function Modal({
  isOpen,
  onClose,
  title,
  children,
  size = 'md',
  closeOnBackdropClick = true,
}) {
  if (!isOpen) return null;

  // Handle escape key press (same gate as backdrop — explicit close button only when false)
  useEffect(() => {
    const handleEscape = (event) => {
      if (event.key === 'Escape' && closeOnBackdropClick) {
        onClose();
      }
    };

    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [onClose, closeOnBackdropClick]);

  const sizeClasses = {
    sm: 'max-w-md',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
    xxl: 'max-w-6xl',
    xxxl: 'max-w-7xl'
  };

  return (
    <div className="fixed inset-0 z-[100] overflow-y-auto">
      {/* Above layout header (z-50) so the dim covers Threat Management bar */}
      <div className="flex min-h-screen items-center justify-center p-4">
        <div 
          className="fixed inset-0 bg-gray-500 bg-opacity-75 dark:bg-black/30 transition-opacity"
          onClick={onClose}
          data-testid="modal-backdrop"
        />
        
        <div className={`relative bg-white dark:bg-gray-950 rounded-lg shadow-xl ${sizeClasses[size]} w-full`}>
          <div className="flex items-center justify-between p-6 border-b border-gray-200 dark:border-gray-700">
            <h3 className="text-lg font-medium text-gray-900 dark:text-white">{title}</h3>
            <button
              type="button"
              onClick={onClose}
              tabIndex={0}
              className="text-gray-400 hover:text-gray-600 dark:text-gray-500 dark:hover:text-gray-300 transition-colors"
            >
              <X className="h-6 w-6" />
            </button>
          </div>
          
          <div className="p-6 max-h-[75vh] overflow-y-auto">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
