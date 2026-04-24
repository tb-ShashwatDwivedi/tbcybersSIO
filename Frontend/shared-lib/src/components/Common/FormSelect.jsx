import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown } from 'lucide-react';

const FormSelect = React.forwardRef(({
  label,
  options = [],
  value,
  onChange,
  onBlur,
  error,
  required = false,
  disabled = false,
  placeholder = 'Select an option',
  className = '',
  helpText,
  size = 'md',
  id,
  isRequired=false,
  ...props
}, ref) => {
  // Generate a unique ID for the select if not provided
  const selectId = id || `form-select-${Math.random().toString(36).substr(2, 9)}`;

  const sizeClasses = {
    sm: 'px-3 py-2 text-sm min-h-[36px]',
    md: 'px-4 py-3 text-base min-h-[44px]',
    lg: 'px-4 py-4 text-lg min-h-[52px]'
  };

  const selectClasses = `
    w-full text-left rounded-lg border transition-all duration-200 ease-in-out appearance-none
    ${sizeClasses[size]}
    pr-12
    ${error 
      // ? 'border-red-500 dark:border-red-400 bg-red-50 dark:bg-red-900/20 focus:border-red-500 focus:ring-red-500/20' 
      // : 'border-gray-300 dark:border-white bg-white dark:bg-gray-900 focus:border-blue-500 dark:focus:border-blue-400 focus:ring-blue-500/20 dark:focus:ring-blue-400/20'
    }
    ${disabled 
      ? 'opacity-60 cursor-not-allowed bg-gray-100 dark:bg-gray-950' 
      : 'hover:border-gray-400 dark:hover:border-gray-500 cursor-pointer'
    }
    border-gray-300 dark:border-white bg-white dark:bg-gray-900 focus:border-blue-500 dark:focus:border-blue-400 focus:ring-blue-500/20 dark:focus:ring-blue-400/20
    text-gray-900 dark:text-white
    focus:outline-none focus:ring-2 shadow-sm
    ${className}
  `.trim().replace(/\s+/g, ' ');

  // Custom dropdown for single-select mode
  const isMultiple = !!props.multiple;
  const [open, setOpen] = useState(false);
  const [highlightIndex, setHighlightIndex] = useState(-1);
  const [openDirection, setOpenDirection] = useState('down');
  const containerRef = useRef(null);
  const menuRef = useRef(null);
  const [menuStyle, setMenuStyle] = useState({});

  useEffect(() => {
    if (!open) return;
    function onDocClick(e) {
      const clickedInsideContainer = containerRef.current && containerRef.current.contains(e.target);
      const clickedInsideMenu = menuRef.current && menuRef.current.contains(e.target);
      if (!clickedInsideContainer && !clickedInsideMenu) {
        setOpen(false);
        setHighlightIndex(-1);
      }
    }
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);

  useEffect(() => {
    if (!open || isMultiple) return;
    const container = containerRef.current;
    if (!container) return;

    const rect = container.getBoundingClientRect();
    const viewportHeight = window.innerHeight || document.documentElement.clientHeight || 0;
    const spaceBelow = viewportHeight - rect.bottom;
    const spaceAbove = rect.top;
    // 64 = max-h-64 -> 16rem (256px), plus small spacing buffer.
    const estimatedMenuHeight = Math.min((options?.length || 0) * 36, 256) + 16;

    if (spaceBelow < estimatedMenuHeight && spaceAbove > spaceBelow) {
      setOpenDirection('up');
      return;
    }
    setOpenDirection('down');
  }, [open, isMultiple, options]);

  useEffect(() => {
    if (!open || isMultiple) return;

    const updateMenuPosition = () => {
      const container = containerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const viewportHeight = window.innerHeight || document.documentElement.clientHeight || 0;

      if (openDirection === 'up') {
        setMenuStyle({
          position: 'fixed',
          left: rect.left,
          width: rect.width,
          bottom: viewportHeight - rect.top + 8,
          zIndex: 9999,
        });
        return;
      }

      setMenuStyle({
        position: 'fixed',
        left: rect.left,
        width: rect.width,
        top: rect.bottom + 8,
        zIndex: 9999,
      });
    };

    updateMenuPosition();
    window.addEventListener('resize', updateMenuPosition);
    window.addEventListener('scroll', updateMenuPosition, true);
    return () => {
      window.removeEventListener('resize', updateMenuPosition);
      window.removeEventListener('scroll', updateMenuPosition, true);
    };
  }, [open, openDirection, isMultiple]);

  const selectedOption = options.find(o => o.value === value);

  function handleSelect(val, index) {
    if (disabled) return;
    const syntheticEvent = { target: { value: val } };
    onChange && onChange(syntheticEvent);
    setOpen(false);
    setHighlightIndex(index ?? -1);
  }

  function onKeyDown(e) {
    if (disabled || isMultiple) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setHighlightIndex(prev => Math.min((prev < 0 ? -1 : prev) + 1, options.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setOpen(true);
      setHighlightIndex(prev => Math.max((prev < 0 ? options.length : prev) - 1, 0));
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
      } else if (highlightIndex >= 0) {
        const opt = options[highlightIndex];
        handleSelect(opt?.value, highlightIndex);
      }
    } else if (e.key === 'Escape') {
      setOpen(false);
      setHighlightIndex(-1);
    }
  }

  return (
    <div className="space-y-2" ref={containerRef}>
      
      <div className="flex gap-2">
        {label && (
          <label htmlFor={selectId} className="text-sm font-medium text-gray-700 dark:text-gray-300">
            {label}
            {(required || isRequired) && <span className="text-red-500 ml-1">*</span>}
          </label>
        )}
        {error && (
          <p className="text-sm font-medium text-red-500">
            {error}
          </p>
        )}
      </div>

      {/* Multiple mode: keep native select for accessibility */}
      {isMultiple ? (
        <div className="relative">
          <select
            ref={ref}
            id={selectId}
            value={Array.isArray(value) ? value : []}
            onChange={onChange}
            onBlur={onBlur}
            disabled={disabled}
            required={required}
            tabIndex={0}
            className={selectClasses}
            {...props}
          >
            {placeholder && (
              <option value="" disabled className="text-gray-500 dark:text-gray-400">
                {placeholder}
              </option>
            )}
            {options.map((option, index) => (
              <option 
                key={option.value !== null && option.value !== undefined ? option.value : `option-${index}`}
                value={option.value !== null && option.value !== undefined ? option.value : ''}
                className="bg-white dark:bg-gray-900 text-gray-900 dark:text-white"
              >
                {option.label || option.text}
              </option>
            ))}
          </select>
          <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none">
            <ChevronDown className="h-5 w-5 text-gray-400 dark:text-gray-500" />
          </div>
        </div>
      ) : (
        // Single-select: custom dropdown
        <div className="relative">
          <button
            id={selectId}
            type="button"
            disabled={disabled}
            aria-haspopup="listbox"
            aria-expanded={open}
            className={selectClasses}
            onClick={() => !disabled && setOpen(o => !o)}
            onKeyDown={onKeyDown}
          >
            <span className={selectedOption ? 'text-gray-900 dark:text-white' : 'text-gray-500 dark:text-gray-400'}>
              {selectedOption ? (selectedOption.label || selectedOption.text) : (placeholder || 'Select...')}
            </span>
          </button>
          <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none">
            <ChevronDown className="h-5 w-5 text-gray-400 dark:text-gray-500" />
          </div>

          {open && createPortal(
            <div
              ref={menuRef}
              role="listbox"
              tabIndex={-1}
              style={menuStyle}
              className="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 shadow-lg overflow-hidden"
            >
              <ul className="max-h-64 overflow-auto py-1">
                {options.map((option, index) => {
                  const isSelected = option.value === value;
                  const isHighlighted = index === highlightIndex;
                  return (
                    <li key={option.value !== null && option.value !== undefined ? option.value : `option-${index}`}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onMouseEnter={() => setHighlightIndex(index)}
                        onClick={() => handleSelect(option.value, index)}
                        className={`
                          w-full text-left px-4 py-2
                          ${isHighlighted ? 'bg-blue-50 dark:bg-blue-900/30' : ''}
                          ${isSelected ? 'text-blue-700 dark:text-blue-300 font-medium' : 'text-gray-700 dark:text-gray-200'}
                          hover:bg-blue-50 dark:hover:bg-blue-900/30
                        `.trim().replace(/\s+/g, ' ')}
                      >
                        {option.label || option.text}
                      </button>
                    </li>
                  );
                })}
                {options.length === 0 && (
                  <li className="px-4 py-2 text-sm text-gray-500 dark:text-gray-400">No options</li>
                )}
              </ul>
            </div>,
            document.body
          )}
        </div>
      )}
      
      {helpText && !error && (
        <p className="text-sm text-gray-500 dark:text-gray-400">
          {helpText}
        </p>
      )}
    </div>
  );
});

FormSelect.displayName = 'FormSelect';

export default FormSelect; 