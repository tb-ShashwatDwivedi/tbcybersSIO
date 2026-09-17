import React from "react";

export default function PageHeader({ title, description, action }) {
    return (
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
                <h1 className="text-2xl font-semibold tracking-tight text-white">
                    {title}
                </h1>
                {description && (
                    <p className="mt-1 text-sm text-slate-400">
                        {description}
                    </p>
                )}
            </div>
            {action}
        </div>
    );
}
