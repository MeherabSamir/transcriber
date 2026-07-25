// gemini.js
export async function uploadFileToGemini(file, apiKey, onProgress) {
  // 1. Initiate upload (resumable)
  // For simplicity and browser compatibility, we can just use the simple upload if the file is < 2GB.
  // Wait, resumable upload is safer for large files and works better with CORS.
  // Actually, let's use the simple upload endpoint for now, it's easier to implement in one shot.
  
  // Actually, Gemini simple upload requires multipart/related request.
  // Let's use the standard `upload/v1beta/files` with resumable upload since it's cleaner.

  const cleanApiKey = apiKey.trim().replace(/^["']|["']$/g, '');
  const initUrl = `https://generativelanguage.googleapis.com/upload/v1beta/files`;
  
  const initRes = await fetch(initUrl, {
    method: 'POST',
    headers: {
      'x-goog-api-key': cleanApiKey,
      'X-Goog-Upload-Protocol': 'resumable',
      'X-Goog-Upload-Command': 'start',
      'X-Goog-Upload-Header-Content-Length': file.size.toString(),
      'X-Goog-Upload-Header-Content-Type': file.type,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ file: { display_name: file.name } })
  });

  if (!initRes.ok) {
    const error = await initRes.json();
    throw new Error(error.error?.message || 'Failed to initialize upload');
  }

  const uploadUrl = initRes.headers.get('x-goog-upload-url');
  if (!uploadUrl) {
    throw new Error('No upload URL returned');
  }

  // 2. Upload the bytes
  const uploadRes = await fetch(uploadUrl, {
    method: 'POST',
    headers: {
      'x-goog-api-key': cleanApiKey,
      'X-Goog-Upload-Protocol': 'resumable',
      'X-Goog-Upload-Command': 'upload, finalize',
      'X-Goog-Upload-Offset': '0',
      'Content-Length': file.size.toString(),
    },
    body: file
  });

  if (!uploadRes.ok) {
    const error = await uploadRes.json();
    throw new Error(error.error?.message || 'Failed to upload file');
  }

  const uploadData = await uploadRes.json();
  return uploadData.file;
}

export async function generateTranscription(fileData, apiKey, modelId = 'gemini-flash-latest') {
  const cleanApiKey = apiKey.trim().replace(/^["']|["']$/g, '');
  // Check state first to see if it's processing (audio/video requires processing)
  let isProcessing = true;
  while (isProcessing) {
    const checkRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/${fileData.name}`, {
      headers: {
        'x-goog-api-key': cleanApiKey
      }
    });
    if (!checkRes.ok) {
        throw new Error('Failed to check file status');
    }
    const checkData = await checkRes.json();
    if (checkData.state === 'ACTIVE') {
        isProcessing = false;
    } else if (checkData.state === 'FAILED') {
        throw new Error('File processing failed on Google servers.');
    } else {
        // Wait 2 seconds before checking again
        await new Promise(resolve => setTimeout(resolve, 2000));
    }
  }

  const generateUrl = `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent`;
  
  const payload = {
    systemInstruction: {
      parts: [
        {
          text: "You are a professional transcription engine. Your sole purpose is to output a 100% accurate, word-for-word transcript of the audio file. You must transcribe everything sequentially starting exactly from 00:00. Do NOT summarize. Do NOT omit any words. Do NOT compress the middle. It is entirely acceptable if your response is abruptly cut off due to length limits. Priority is absolute verbatim accuracy."
        }
      ]
    },
    contents: [
      {
        parts: [
          {
            fileData: {
              mimeType: fileData.mimeType,
              fileUri: fileData.uri
            }
          },
          {
            text: "Please transcribe the attached audio file verbatim."
          }
        ]
      }
    ],
    safetySettings: [
      {
        category: "HARM_CATEGORY_HARASSMENT",
        threshold: "BLOCK_NONE"
      },
      {
        category: "HARM_CATEGORY_HATE_SPEECH",
        threshold: "BLOCK_NONE"
      },
      {
        category: "HARM_CATEGORY_SEXUALLY_EXPLICIT",
        threshold: "BLOCK_NONE"
      },
      {
        category: "HARM_CATEGORY_DANGEROUS_CONTENT",
        threshold: "BLOCK_NONE"
      }
    ],
    generationConfig: {
      maxOutputTokens: 8192,
      temperature: 0.1
    }
  };

  const response = await fetch(generateUrl, {
    method: 'POST',
    headers: {
      'x-goog-api-key': cleanApiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error?.message || 'Failed to generate transcription');
  }

  const data = await response.json();
  
  if (data.promptFeedback && data.promptFeedback.blockReason) {
    throw new Error(`Prompt blocked by safety settings: ${data.promptFeedback.blockReason}`);
  }

  if (data.candidates && data.candidates.length > 0) {
    const candidate = data.candidates[0];
    if (candidate.finishReason === 'SAFETY') {
      throw new Error('Transcription blocked due to safety restrictions.');
    }
    if (candidate.content && candidate.content.parts && candidate.content.parts.length > 0) {
      return candidate.content.parts[0].text;
    }
  }
  
  console.error("Unexpected API response structure:", data);
  throw new Error('No transcription returned. The file might be too large or empty.');
}
