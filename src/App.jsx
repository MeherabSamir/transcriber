import React, { useState, useEffect, useRef } from 'react';
import { UploadCloud, Key, FileAudio, Loader2, Copy, CheckCircle2, AlertCircle } from 'lucide-react';
import { uploadFileToGemini, generateTranscription } from './gemini';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

function App() {
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY || '';
  const [file, setFile] = useState(null);
  const [status, setStatus] = useState('idle');
  const [errorMsg, setErrorMsg] = useState('');
  const [transcript, setTranscript] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [copied, setCopied] = useState(false);
  const [modelId, setModelId] = useState('gemini-flash-latest');
  const fileInputRef = useRef(null);

  const onDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const onDragLeave = () => {
    setIsDragging(false);
  };

  const onDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileSelection(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      handleFileSelection(e.target.files[0]);
    }
  };

  const handleFileSelection = (selectedFile) => {
    // Only accept audio or video
    if (selectedFile.type.startsWith('audio/') || selectedFile.type.startsWith('video/')) {
      setFile(selectedFile);
      setTranscript('');
      setStatus('idle');
      setErrorMsg('');
    } else {
      setErrorMsg('Please select a valid audio or video file.');
    }
  };

  const handleTranscribe = async () => {
    if (!apiKey) {
      setErrorMsg('Please enter your Google AI API Key.');
      return;
    }
    if (!file) {
      setErrorMsg('Please select a file to transcribe.');
      return;
    }

    try {
      setErrorMsg('');
      setStatus('uploading');
      
      const fileData = await uploadFileToGemini(file, apiKey);
      
      setStatus('generating');
      
      const result = await generateTranscription(fileData, apiKey, modelId);
      
      setTranscript(result);
      setStatus('success');
    } catch (err) {
      console.error(err);
      setErrorMsg(err.message || 'An error occurred during transcription.');
      setStatus('error');
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(transcript);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="container">
      <div className="flex-col flex-center gap-sm">
        <h1>Transcriber</h1>
        <p style={{ color: 'var(--text-secondary)' }}>
          High-accuracy audio and video transcription powered by Google Gemini.
        </p>
      </div>

      <div className="glass-panel flex-col gap-lg">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          <label style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>Select AI Model:</label>
          <select 
            value={modelId} 
            onChange={(e) => setModelId(e.target.value)}
            style={{ 
              padding: '0.75rem', 
              borderRadius: '8px', 
              background: 'var(--bg-secondary)', 
              color: 'var(--text-primary)', 
              border: '1px solid var(--border-glass)',
              outline: 'none',
              cursor: 'pointer',
              fontSize: '1rem'
            }}
          >
            <option value="gemini-flash-latest">Gemini Flash (Default, Fast & Free)</option>
            <option value="gemini-3.6-flash">Gemini 3.6 Flash (Specific Version)</option>
            <option value="gemini-pro-latest">Gemini Pro Latest (Highest Accuracy, Check Quota)</option>
          </select>
        </div>

        {/* File Drop Zone */}
        <div 
          className={`drop-zone ${isDragging ? 'drag-active' : ''}`}
          onDragOver={onDragOver}
          onDragLeave={onDragLeave}
          onDrop={onDrop}
          onClick={() => fileInputRef.current?.click()}
        >
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            accept="audio/*,video/*"
            style={{ display: 'none' }}
          />
          
          {file ? (
            <div className="flex-col flex-center gap-sm">
              <FileAudio size={48} className="drop-icon" style={{ color: 'var(--success)' }} />
              <h3 style={{ color: 'var(--text-primary)' }}>{file.name}</h3>
              <p style={{ color: 'var(--text-secondary)' }}>
                {(file.size / (1024 * 1024)).toFixed(2)} MB • Click or drag to replace
              </p>
            </div>
          ) : (
            <>
              <UploadCloud size={48} className="drop-icon" />
              <div>
                <h3 style={{ color: 'var(--text-primary)', marginBottom: '0.5rem' }}>Upload Audio or Video</h3>
                <p style={{ color: 'var(--text-secondary)' }}>Drag and drop your file here, or click to browse</p>
              </div>
            </>
          )}
        </div>

        {/* Status & Action */}
        <div className="flex-center">
          <button 
            className="btn btn-primary" 
            onClick={handleTranscribe}
            disabled={!file || !apiKey || status === 'uploading' || status === 'generating'}
            style={{ width: '100%', padding: '1rem' }}
          >
            {status === 'uploading' && <><Loader2 className="animate-spin" size={20} /> Uploading to Gemini...</>}
            {status === 'generating' && <><Loader2 className="animate-spin" size={20} /> Generating Transcription...</>}
            {status === 'idle' && 'Transcribe Media'}
            {status === 'success' && 'Transcribe Again'}
            {status === 'error' && 'Retry Transcription'}
          </button>
        </div>

        {/* Error Message */}
        {errorMsg && (
          <div className="status-error status-message flex-center" style={{ justifyContent: 'flex-start', gap: '0.5rem' }}>
            <AlertCircle size={20} />
            {errorMsg}
          </div>
        )}

        {/* Result Area */}
        {(transcript || status === 'success') && (
          <div className="flex-col gap-sm" style={{ marginTop: '1rem' }}>
            <div className="flex-center" style={{ justifyContent: 'space-between' }}>
              <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <CheckCircle2 size={20} style={{ color: 'var(--success)' }} /> Transcription Ready
              </h3>
              <button className="btn btn-secondary" onClick={handleCopy} style={{ padding: '0.5rem 1rem', fontSize: '0.875rem' }}>
                {copied ? <CheckCircle2 size={16} /> : <Copy size={16} />}
                {copied ? 'Copied!' : 'Copy to Clipboard'}
              </button>
            </div>
            <div className="transcript-box" style={{ lineHeight: '1.6' }}>
              <ReactMarkdown remarkPlugins={[remarkGfm]}>
                {transcript}
              </ReactMarkdown>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default App;
