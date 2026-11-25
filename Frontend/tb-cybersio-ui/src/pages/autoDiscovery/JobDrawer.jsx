import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ExternalLink } from 'lucide-react'
import { DetailsDrawer } from '@tb/cybersio-platform-shared'
import { StatusPill, Kv, btnPrimary, btnGhost } from './bits'

function JobDrawer({ job, onClose }) {
  const navigate = useNavigate()
  const [tab, setTab] = useState('properties')
  if (!job) return null

  const tabs = [
    { id: 'properties', label: 'Properties' },
    { id: 'results', label: `Discovery Results (${job.discovered})` },
    { id: 'failed', label: `Failed Targets (${job.failed})` },
  ]

  return (
    <DetailsDrawer
      title={`${job.name} (${job.id})`}
      isOpen={Boolean(job)}
      onClose={onClose}
      width="40vw"
    >
      <div className="p-1">
        <div className="rounded-lg border border-amber-200 bg-amber-50 dark:bg-amber-900/20 dark:border-amber-800 p-3 mb-4">
          <div className="flex items-center justify-between gap-3">
            <StatusPill status={job.status} />
            <span className="text-xs theme-text-secondary">
              {job.discovered} discovered · {job.failed} failed · {job.targets} total
            </span>
          </div>
          <p className="text-xs theme-text-secondary mt-2">{job.note}</p>
        </div>

        <div className="flex gap-4 border-b theme-border-primary mb-3">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`pb-2 text-sm ${
                tab === t.id
                  ? 'text-blue-600 border-b-2 border-blue-600 font-medium'
                  : 'theme-text-secondary'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'properties' ? (
          <div>
            <Kv label="Job ID" value={job.id} />
            <Kv label="Discovery Mode" value={job.mode} />
            <Kv label="Discovery Target" value={`${job.target} Discovery`} />
            <Kv label="Discovery Scope" value={job.scope} />
            <Kv label="Discovery Credentials" value={job.credentials} />
            <Kv label="Discovery Type" value={job.discoveryType} />
            <Kv label="Schedule Cadence" value={job.cadence} />
            <Kv label="Created By" value={job.createdBy} />
            <Kv label="Created On" value={job.createdOn} />
            <Kv label="Start Time" value={job.startTime} />
            <Kv label="End Time" value={job.endTime} />
            <Kv label="Next Run" value={job.nextRun} />
          </div>
        ) : (
          <p className="text-sm theme-text-secondary py-6 text-center">
            {tab === 'results' ? 'No discovery results to show yet.' : 'No failed targets.'}
          </p>
        )}

        <div className="flex justify-end gap-2 mt-6">
          <button type="button" className={btnGhost} onClick={onClose}>Close</button>
          <button
            type="button"
            className={btnPrimary}
            onClick={() => {
              onClose()
              navigate('/cybersio/autodiscovery/assets')
            }}
          >
            Open in Discovered Assets
            <ExternalLink className="w-4 h-4" />
          </button>
        </div>
      </div>
    </DetailsDrawer>
  )
}

export default JobDrawer
