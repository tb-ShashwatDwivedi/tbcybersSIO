import React from 'react'

function Header({ heading, description, buttonText, onButtonClick }) {
  return (
    <div className="flex items-center justify-between mb-6">
      {/* Heading and description */}
      <div>
        <h1 className="text-3xl font-bold theme-text-primary">{heading}</h1>
        <p className="text-sm theme-text-secondary">{description}</p>
      </div>

      {/* Button on the right */}
      {buttonText && (
        <button
          onClick={onButtonClick}
          className="btn btn-primary"
        >
          {buttonText}
        </button>
      )}
    </div>
  )
}

export default Header
