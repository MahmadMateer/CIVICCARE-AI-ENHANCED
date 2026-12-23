import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Send, Minimize2, X, Clock, Bot, Copy, Check,
  AlertCircle, Trash2, ArrowRight, Sparkles
} from 'lucide-react'
import { api } from '../api.js'
import { getUser } from '../authStorage.js'
import { t } from '../i18n.js'

const SUGGESTIONS = [
  'How can I report a road problem?',
  'How do I track my complaint?',
  'Which department handles garbage problems?',
  'How can I update my complaint?',
  'What does In Progress mean?',
  'How do I contact the concerned department?',
]

function renderSafeLine(line) {
  const parts = line.split(/(\*\*.*?\*\*)/g)
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>
    }
    return <span key={idx}>{part}</span>
  })
}

export default function Chatbot() {
  const [open, setOpen] = useState(false)
  const [minimized, setMinimized] = useState(false)
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [typing, setTyping] = useState(false)
  const [loadingHistory, setLoadingHistory] = useState(false)
  const [error, setError] = useState(null)
  const [demoMode, setDemoMode] = useState(null)
  const [aiEnabled, setAiEnabled] = useState(true)
  const [conversationId, setConversationId] = useState(null)
  const [copiedId, setCopiedId] = useState(null)

  const messagesEndRef = useRef(null)
  const inputRef = useRef(null)
  const navigate = useNavigate()
  const user = getUser()

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, typing])

  useEffect(() => {
    const openHandler = () => {
      setOpen(true)
      setMinimized(false)
    }
    window.addEventListener('civiccare:open-chatbot', openHandler)
    return () => window.removeEventListener('civiccare:open-chatbot', openHandler)
  }, [])

  useEffect(() => {
    let active = true
    api.get('/ai/status')
      .then((res) => {
        if (!active) return
        setDemoMode(Boolean(res?.data?.demo))
        setAiEnabled(res?.data?.enabled !== false)
      })
      .catch(() => {
        if (active) setDemoMode(true)
      })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!open || !user) return
    let active = true
    setLoadingHistory(true)
    api.get('/ai/chat/history')
      .then((res) => {
        if (!active) return
        const convId = res?.data?.activeConversationId || null
        const hist = res?.data?.messages || []
        if (convId) setConversationId(convId)
        if (hist.length) {
          setMessages(hist.map((m) => ({
            id: m.id,
            role: m.role === 'USER' ? 'user' : 'assistant',
            content: m.content,
            time: new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            demo: Boolean(m.metadata?.demo),
            intent: m.intent,
            actions: m.metadata?.actions || [],
            complaints: m.metadata?.complaints || [],
          })))
        }
      })
      .catch(() => {})
      .finally(() => { if (active) setLoadingHistory(false) })
    return () => { active = false }
  }, [open])

  function formatTime() {
    return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }

  async function sendText(rawText) {
    const text = (rawText || '').trim()
    if (!text || typing) return

    const userMsg = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: text,
      time: formatTime(),
    }
    setMessages((prev) => [...prev, userMsg])
    setInput('')
    setError(null)
    setTyping(true)

    try {
      const res = await api.post('/ai/chat', {
        message: text,
        conversationId,
      })
      const data = res?.data || {}
      if (data.conversationId) setConversationId(data.conversationId)
      const assistantMsg = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: data.response || 'No response received.',
        time: formatTime(),
        demo: Boolean(data.demo),
        intent: data.intent,
        actions: data.actions || [],
        complaints: data.complaints || [],
      }
      setMessages((prev) => [...prev, assistantMsg])
    } catch (err) {
      const msg = err.message || 'Failed to reach CIVICCARE Assistant. Please try again.'
      setError(msg)
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          content: "I'm having trouble connecting right now. Please try again shortly, or check your complaint directly in My Complaints.",
          time: formatTime(),
          error: true,
          actions: [{ type: 'navigate', label: 'Go to My Complaints', to: '/citizen/complaints' }],
        },
      ])
    } finally {
      setTyping(false)
    }
  }

  function handleSubmit(e) {
    e.preventDefault()
    sendText(input)
  }

  async function clearConversation() {
    setMessages([])
    setError(null)
    const target = conversationId ? `/ai/chat/history/${conversationId}` : '/ai/chat/history'
    setConversationId(null)
    await api.delete(target).catch(() => {})
  }

  function copyMessage(id, content) {
    navigator.clipboard?.writeText(content).then(() => {
      setCopiedId(id)
      setTimeout(() => setCopiedId(null), 1500)
    }).catch(() => {})
  }

  const header = (
    <div className="chat-header">
      <div className="chat-avatar">
        <Bot size={20} />
      </div>
      <div className="chat-info">
        <div className="chat-name">{t('chatbotTitle')}</div>
        <div className="chat-status">
          <span className={`status-dot ${!aiEnabled ? 'offline' : demoMode ? 'demo' : 'online'}`} />
          {!aiEnabled ? 'Disabled' : demoMode === true ? t('demoMode') : demoMode === false ? t('online') : 'Connecting…'}
        </div>
      </div>
      <div className="chat-header-actions">
        <button
          type="button"
          className="icon-btn"
          onClick={() => { setMinimized(!minimized); setOpen(true) }}
          title={minimized ? 'Expand' : 'Minimize'}
        >
          <Minimize2 size={15} />
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={() => { setOpen(false); setMinimized(false) }}
          title="Close"
        >
          <X size={15} />
        </button>
      </div>
    </div>
  )

  if (!open) {
    return (
      <div className="chatbot-container">
        <button
          type="button"
          className="chatbot-fab"
          onClick={() => { setOpen(true); setMinimized(false) }}
          aria-label="Open CIVICCARE Assistant"
          title="CIVICCARE Assistant"
        >
          <Bot size={24} />
          <span className="unread-dot" />
        </button>
      </div>
    )
  }

  if (minimized) {
    return (
      <div className="chatbot-container minimized">
        <button
          type="button"
          className="chatbot-fab"
          onClick={() => setMinimized(false)}
          aria-label="Restore CIVICCARE Assistant"
        >
          <Bot size={24} />
          <span className="unread-dot" />
        </button>
      </div>
    )
  }

  return (
    <div className="chatbot-container open">
      <div className="chat-window" role="dialog" aria-label="CIVICCARE Assistant">
        {header}
        <div className="chat-messages">
          {loadingHistory && (
            <div className="chat-welcome">
              <p>Loading conversation…</p>
            </div>
          )}
          {!loadingHistory && messages.length === 0 && (
            <div className="chat-welcome">
              <div className="welcome-badge"><Sparkles size={14} /> AI Civic Helper</div>
              <div className="welcome-text">
                <h3>Hello{user?.name ? `, ${user.name.split(' ')[0]}` : ''}!</h3>
                <p>{t('chatbotSubtitle')}</p>
              </div>
              <div className="suggestions">
                {SUGGESTIONS.map((s) => (
                  <button
                    type="button"
                    key={s}
                    className="suggestion-chip"
                    onClick={() => sendText(s)}
                  >
                    <Clock size={12} /> {s}
                  </button>
                ))}
              </div>
              {demoMode === true && (
                <div className="demo-note">
                  <AlertCircle size={13} /> Demo mode active — answers use verified CIVICCARE database data without an external LLM key.
                </div>
              )}
            </div>
          )}

          {messages.map((msg) => (
            <div key={msg.id} className={`chat-message ${msg.role}`}>
              <div className={`chat-avatar ${msg.role}`}>
                {msg.role === 'user' ? (
                  <span>{user?.name?.charAt(0)?.toUpperCase() || 'U'}</span>
                ) : (
                  <Bot size={16} />
                )}
              </div>
              <div className="chat-bubble-wrap">
                <div className={`chat-bubble ${msg.error ? 'is-error' : ''}`}>
                  <div className="chat-content">
                    {msg.content.split('\n').map((line, i) => (
                      <div key={i} className="chat-line">{line ? renderSafeLine(line) : '\u00A0'}</div>
                    ))}
                  </div>
                  {msg.actions && msg.actions.length > 0 && (
                    <div className="chat-actions-row">
                      {msg.actions.map((act, idx) => (
                        <button
                          key={idx}
                          type="button"
                          className="chat-action-btn"
                          onClick={() => {
                            if (act.to) navigate(act.to)
                          }}
                        >
                          {act.label} <ArrowRight size={12} />
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="chat-meta">
                    <span>{msg.time}</span>
                    {msg.demo && <span className="demo-tag">Demo</span>}
                    {msg.error && <span className="error-tag">Offline</span>}
                    <button
                      type="button"
                      className="copy-btn"
                      onClick={() => copyMessage(msg.id, msg.content)}
                      title="Copy message"
                    >
                      {copiedId === msg.id ? <Check size={11} /> : <Copy size={11} />}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}

          {typing && (
            <div className="chat-message assistant">
              <div className="chat-avatar assistant"><Bot size={16} /></div>
              <div className="chat-bubble typing">
                <span /><span /><span />
              </div>
            </div>
          )}

          {error && (
            <div className="chat-error-banner">
              <AlertCircle size={13} /> {error}
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        <div className="chat-input-area">
          <button
            type="button"
            className="clear-btn"
            onClick={clearConversation}
            title="Clear conversation"
            aria-label="Clear conversation"
          >
            <Trash2 size={15} />
          </button>
          <form className="chat-form" onSubmit={handleSubmit}>
            <input
              ref={inputRef}
              className="chat-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t('typeMessage')}
              disabled={typing}
            />
            <button
              className="send-btn"
              type="submit"
              disabled={typing || !input.trim()}
              aria-label="Send message"
            >
              <Send size={16} />
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
