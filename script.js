/**
 * Late-Stage Pregnancy Symptom Checker Logic
 */

import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

document.addEventListener('DOMContentLoaded', () => {
    // DOM Elements
    const homeSection = document.getElementById('home-section');
    const formSection = document.getElementById('form-section');
    const resultSection = document.getElementById('result-section');
    const symptomForm = document.getElementById('symptom-form');
    const weekInput = document.getElementById('gestational-week');
    const weekDisplay = document.getElementById('week-display');
    const langSelect = document.getElementById('lang-select');
    
    const startBtn = document.getElementById('start-btn');
    const backBtn = document.getElementById('back-btn');
    const restartBtn = document.getElementById('restart-btn');
    const saveContactsBtn = document.getElementById('save-contacts-btn');
    const stopAlarmBtn = document.getElementById('stop-alarm-btn');
    const stopAlarmBannerBtn = document.getElementById('stop-alarm-banner');
    const callDoctorBtn = document.getElementById('call-doctor-btn');
    const triggerSmsBtn = document.getElementById('trigger-sms-btn');
    
    const alarmSound = document.getElementById('alarm-sound');
    const emergencyBanner = document.getElementById('emergency-banner');

    // State
    let currentLang = 'en';
    const translationCache = {};
    let emergencyContacts = [];
    let lastScore = null;

    // Load contacts
    loadContacts();

    // Update week display
    weekInput.addEventListener('input', (e) => {
        weekDisplay.textContent = `Week ${e.target.value}`;
    });

    // Navigation
    startBtn.addEventListener('click', () => {
        showSection('form-section');
        updateProgress(50);
    });

    backBtn.addEventListener('click', () => {
        showSection('home-section');
        updateProgress(0);
    });

    restartBtn.addEventListener('click', () => {
        symptomForm.reset();
        weekDisplay.textContent = 'Week 32';
        stopAlarm();
        showSection('form-section');
        updateProgress(50);
    });

    // Emergency Contact Logic
    saveContactsBtn.addEventListener('click', () => {
        const c1 = document.getElementById('contact1').value.trim();
        const c2 = document.getElementById('contact2').value.trim();
        const c3 = document.getElementById('contact3').value.trim();
        const c4 = document.getElementById('contact4').value.trim();
        const c5 = document.getElementById('contact5').value.trim();
        
        emergencyContacts = [c1, c2, c3, c4, c5].filter(c => c !== '');
        localStorage.setItem('emergency_contacts', JSON.stringify(emergencyContacts));
        
        const status = document.getElementById('contact-status');
        status.textContent = '✅ Contacts saved successfully!';
        setTimeout(() => status.textContent = '', 3000);
    });

    function loadContacts() {
        const saved = localStorage.getItem('emergency_contacts');
        if (saved) {
            emergencyContacts = JSON.parse(saved);
            if (emergencyContacts[0]) document.getElementById('contact1').value = emergencyContacts[0];
            if (emergencyContacts[1]) document.getElementById('contact2').value = emergencyContacts[1];
            if (emergencyContacts[2]) document.getElementById('contact3').value = emergencyContacts[2];
            if (emergencyContacts[3]) document.getElementById('contact4').value = emergencyContacts[3];
            if (emergencyContacts[4]) document.getElementById('contact5').value = emergencyContacts[4];
        }
    }

    // Alarm Logic
    function startAlarm() {
        alarmSound.play().catch(e => console.log('Audio play blocked:', e));
        emergencyBanner.style.display = 'flex';
        if (navigator.vibrate) {
            navigator.vibrate([1000, 500, 1000, 500, 1000]);
        }
    }

    function stopAlarm() {
        alarmSound.pause();
        alarmSound.currentTime = 0;
        emergencyBanner.style.display = 'none';
        if (navigator.vibrate) {
            navigator.vibrate(0);
        }
    }

    stopAlarmBtn.addEventListener('click', stopAlarm);
    stopAlarmBannerBtn.addEventListener('click', stopAlarm);
    
    callDoctorBtn.addEventListener('click', () => {
        window.location.href = 'tel:911'; // Fallback to emergency services
    });

    triggerSmsBtn.addEventListener('click', () => {
        sendSMS(lastScore);
    });

    function sendSMS(score = null) {
        if (emergencyContacts.length === 0) return;
        
        const numbers = emergencyContacts.join(",");
        let message = "🚨 Pregnancy Health Alert\nPossible risk detected in health symptoms.\n";
        if (score !== null) {
            message += `Risk Score: ${score} / 40\n`;
        }
        message += "Please check on the patient immediately and seek medical advice if necessary.";

        const status = document.getElementById('contact-status');
        status.textContent = '⏳ Sending SMS alert...';

        // 1. Call Server-side API
        fetch("/api/send-sms", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                numbers: numbers,
                message: message
            })
        })
        .then(response => response.json())
        .then(data => {
            console.log("SMS Server Response:", data);
            if (data.return) {
                status.innerHTML = '<i class="fa-solid fa-bullhorn medical-icon-green"></i> SMS Alert Sent via API!';
            } else {
                status.innerHTML = '<i class="fa-solid fa-triangle-exclamation medical-icon-red"></i> API Error: ' + (data.message || 'Check API Key');
                triggerSMSFallback(numbers, message);
            }
        })
        .catch(error => {
            console.error("SMS API Error:", error);
            triggerSMSFallback(numbers, message);
        });
    }

    function triggerSMSFallback(numbers, message) {
        console.log("Triggering SMS Fallback (URI Scheme)");
        // Robust SMS URI for both iOS and Android
        const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
        const separator = isIOS ? '&' : '?';
        const smsUri = `sms:${numbers}${separator}body=${encodeURIComponent(message)}`;
        
        // We show a message to the user because browsers often block automatic URI opens
        const status = document.getElementById('contact-status');
        status.innerHTML = '<i class="fa-solid fa-triangle-exclamation medical-icon-red"></i> API not configured or failed. <a href="' + smsUri + '" style="color: var(--risk-emergency); font-weight: 800; text-decoration: underline;">Click here to send SMS manually</a>';
        
        // Attempt auto-open (might be blocked)
        window.location.href = smsUri;
    }

    // Language Selection
    langSelect.addEventListener('change', async (e) => {
        const newLang = e.target.value;
        if (newLang === currentLang) return;
        
        currentLang = newLang;
        await translateUI(newLang);
    });

    // Form Submission
    symptomForm.addEventListener('submit', (e) => {
        e.preventDefault();
        
        const formData = new FormData(symptomForm);
        const symptoms = {
            week: parseInt(formData.get('week')),
            pain: formData.get('pain'),
            contractions: formData.get('contractions'),
            bleeding: formData.get('bleeding'),
            movement: formData.get('movement'),
            swelling: formData.get('swelling'),
            vision: formData.get('vision')
        };

        const analysis = analyzeSymptoms(symptoms);
        lastScore = analysis.score;
        displayResults(analysis);
        showSection('result-section');
        updateProgress(100);
    });

    /**
     * Navigation helper
     */
    function showSection(sectionId) {
        document.querySelectorAll('section').forEach(s => s.classList.remove('active'));
        document.getElementById(sectionId).classList.add('active');
        window.scrollTo(0, 0);
    }

    /**
     * Progress bar helper
     */
    function updateProgress(percent) {
        const fill = document.querySelector('.progress-fill');
        if (fill) fill.style.width = `${percent}%`;
    }

    /**
     * Intelligence Engine: Rule-based logic & Scoring
     */
    function analyzeSymptoms(data) {
        let score = 0;
        let reasons = [];
        
        // Scoring Model
        const scores = {
            pain: { none: 0, mild: 1, moderate: 3, severe: 6 },
            contractions: { none: 0, irregular: 1, '20mins': 3, '10mins': 5, '5mins': 7 },
            bleeding: { none: 0, spotting: 2, mild: 4, heavy: 8 },
            movement: { normal: 0, reduced: 4, none: 10 },
            swelling: { none: 0, mild: 2, sudden: 6 },
            vision: { none: 0, blurred: 3, spots: 4, severe: 7 }
        };

        score += scores.pain[data.pain];
        score += scores.contractions[data.contractions];
        score += scores.bleeding[data.bleeding];
        score += scores.movement[data.movement];
        score += scores.swelling[data.swelling];
        score += scores.vision[data.vision];

        // Classification Logic
        let risk = 'NORMAL';
        if (score >= 26) risk = 'EMERGENCY';
        else if (score >= 16) risk = 'HIGH';
        else if (score >= 6) risk = 'MONITOR';

        // Specific Emergency Overrides (Safety first)
        if (data.bleeding === 'heavy' || data.movement === 'none' || data.pain === 'severe' || data.contractions === '5mins' || data.vision === 'severe') {
            risk = 'EMERGENCY';
        }
        if (data.swelling === 'sudden' && data.vision !== 'none') {
            risk = 'EMERGENCY';
        }

        // Reasons
        if (data.bleeding === 'heavy') reasons.push('Heavy vaginal bleeding');
        if (data.movement === 'none') reasons.push('No fetal movement');
        if (data.movement === 'reduced') reasons.push('Reduced fetal movement');
        if (data.pain === 'severe') reasons.push('Severe abdominal pain');
        if (data.contractions === '5mins') reasons.push('Frequent contractions (5 mins or less)');
        if (data.vision === 'severe') reasons.push('Severe vision problems');
        if (data.swelling === 'sudden') reasons.push('Sudden swelling in face/hands');
        if (reasons.length === 0) reasons.push('General symptom profile analysis');

        // Possible Causes
        const causes = [];
        if (data.bleeding === 'heavy' || data.bleeding === 'mild') {
            causes.push({ title: 'Vaginal Bleeding', desc: 'Possible placenta complications, premature separation, or cervical issues.' });
        }
        if (data.movement === 'reduced' || data.movement === 'none') {
            causes.push({ title: 'Reduced Movement', desc: 'Could be baby sleep cycle, reduced oxygen supply, or placental insufficiency.' });
        }
        if (data.swelling === 'sudden' && data.vision !== 'none') {
            causes.push({ title: 'Swelling + Vision', desc: 'Possible signs of preeclampsia (high blood pressure in pregnancy).' });
        }
        if (data.contractions !== 'none' && data.contractions !== 'irregular') {
            causes.push({ title: 'Frequent Contractions', desc: 'Signs of early labor, dehydration, or uterine irritation.' });
        }

        // Preventive Guidance
        let prevention = [];
        if (risk === 'NORMAL') {
            prevention = [
                'Stay hydrated (8-10 glasses of water daily)',
                'Rest when tired and avoid heavy lifting',
                'Track fetal movements daily (Kick counts)',
                'Attend all scheduled prenatal checkups',
                'Maintain balanced nutrition'
            ];
        } else if (risk === 'MONITOR' || risk === 'HIGH') {
            prevention = [
                'Monitor symptoms regularly every hour',
                'Rest completely and avoid physical stress',
                'Contact your doctor if symptoms increase',
                'Track contractions and fetal movements carefully'
            ];
        } else {
            prevention = [
                'Seek medical care immediately',
                'Do not delay treatment',
                'Avoid driving yourself if symptoms are severe',
                'Contact your doctor or emergency services'
            ];
        }

        return { risk, score, reasons, causes, prevention };
    }

    /**
     * UI: Display results
     */
    function displayResults(analysis) {
        const riskBadge = document.getElementById('risk-badge');
        const riskTitle = document.getElementById('risk-title');
        const guidanceMsg = document.getElementById('guidance-message');
        const reasonList = document.getElementById('reason-list');
        const emergencyPanel = document.getElementById('emergency-panel');
        const scoreValue = document.getElementById('score-value');
        const riskMeter = document.getElementById('risk-meter');
        const scoreInterp = document.getElementById('score-interpretation');
        const causesList = document.getElementById('causes-list');
        const preventionList = document.getElementById('prevention-list');

        // Score & Meter
        scoreValue.textContent = `${analysis.score} / 40`;
        const meterWidth = Math.min((analysis.score / 40) * 100, 100);
        riskMeter.style.width = `${meterWidth}%`;
        
        let interpText = 'LOW RISK';
        if (analysis.score >= 26) interpText = 'CRITICAL RISK';
        else if (analysis.score >= 16) interpText = 'HIGH RISK';
        else if (analysis.score >= 6) interpText = 'MODERATE RISK';
        scoreInterp.textContent = interpText;

        // Risk Badge & Title
        riskBadge.className = 'risk-badge';
        const riskClass = analysis.risk === 'HIGH' ? 'emergency' : analysis.risk.toLowerCase();
        riskBadge.classList.add(`risk-${riskClass}`);
        riskBadge.textContent = analysis.risk;

        // Set Risk Icon
        let riskIcon = '';
        if (analysis.risk === 'NORMAL') {
            riskIcon = '<i class="fa-solid fa-circle-check medical-icon-green"></i> ';
        } else if (analysis.risk === 'MONITOR') {
            riskIcon = '<i class="fa-solid fa-triangle-exclamation medical-icon-yellow"></i> ';
        } else {
            riskIcon = '<i class="fa-solid fa-triangle-exclamation medical-icon-red"></i> ';
        }

        const titleText = analysis.risk === 'NORMAL' ? 'Normal Pregnancy Symptoms' : 
                         analysis.risk === 'MONITOR' ? 'Monitor & Consult Doctor' : 
                         analysis.risk === 'HIGH' ? 'High Risk - Consult Doctor Soon' :
                         'Emergency Action Required';
        
        riskTitle.innerHTML = riskIcon + titleText;

        // Guidance
        if (analysis.risk === 'EMERGENCY') {
            guidanceMsg.textContent = 'Immediate medical attention is required. Please follow the emergency protocol below.';
        } else if (analysis.risk === 'HIGH') {
            guidanceMsg.textContent = 'Your symptoms indicate a high risk level. Contact your healthcare provider immediately.';
        } else if (analysis.risk === 'MONITOR') {
            guidanceMsg.textContent = 'Your symptoms require professional evaluation soon. Contact your healthcare provider to discuss these symptoms.';
        } else {
            guidanceMsg.textContent = 'Your reported symptoms appear consistent with normal late-stage pregnancy changes.';
        }

        // Reasons
        reasonList.innerHTML = '';
        analysis.reasons.forEach(reason => {
            const li = document.createElement('li');
            li.textContent = reason;
            reasonList.appendChild(li);
        });

        // Causes
        causesList.innerHTML = '';
        if (analysis.causes.length === 0) {
            causesList.innerHTML = '<div class="cause-item"><div class="cause-title">No specific concerns</div><div class="cause-desc">Symptoms appear typical for this stage.</div></div>';
        } else {
            analysis.causes.forEach(cause => {
                const div = document.createElement('div');
                div.className = 'cause-item';
                div.innerHTML = `<div class="cause-title">${cause.title}</div><div class="cause-desc">${cause.desc}</div>`;
                causesList.appendChild(div);
            });
        }

        // Prevention
        preventionList.innerHTML = '';
        analysis.prevention.forEach(tip => {
            const li = document.createElement('li');
            li.textContent = tip;
            preventionList.appendChild(li);
        });

        // Show/hide emergency panel
        const isEmergency = analysis.risk === 'EMERGENCY' || analysis.risk === 'HIGH';
        emergencyPanel.style.display = isEmergency ? 'block' : 'none';
        
        if (analysis.risk === 'EMERGENCY' || analysis.score >= 32) {
            startAlarm();
            updateNotifiedList();
            // Attempt auto-SMS trigger (some browsers might block this without user interaction, 
            // so we also have the manual button)
            setTimeout(() => sendSMS(analysis.score), 1000);
        }

        // Translate results if not English
        if (currentLang !== 'en') {
            translateResults();
        }
    }

    function updateNotifiedList() {
        const list = document.getElementById('notified-contacts-list');
        list.innerHTML = '';
        if (emergencyContacts.length === 0) {
            list.innerHTML = '<li><i class="fa-solid fa-triangle-exclamation medical-icon-red"></i> No emergency contacts saved.</li>';
        } else {
            emergencyContacts.forEach(c => {
                const li = document.createElement('li');
                li.innerHTML = `<i class="fa-solid fa-phone medical-icon-blue"></i> ${c}`;
                list.appendChild(li);
            });
        }
    }

    /**
     * Translation Engine using Gemini
     */
    async function translateUI(lang) {
        if (lang === 'en') {
            location.reload(); // Simplest way to reset to English
            return;
        }

        const elements = document.querySelectorAll('[data-t]');
        const textsToTranslate = Array.from(elements).map(el => el.textContent.trim());
        
        // Also translate select options
        const selects = document.querySelectorAll('select:not(#lang-select)');
        selects.forEach(select => {
            Array.from(select.options).forEach(opt => {
                textsToTranslate.push(opt.textContent.trim());
            });
        });

        try {
            const translated = await callTranslateAPI(textsToTranslate, lang);
            
            let i = 0;
            elements.forEach(el => {
                el.textContent = translated[i++];
            });
            
            selects.forEach(select => {
                Array.from(select.options).forEach(opt => {
                    opt.textContent = translated[i++];
                });
            });

            if (window.lucide) window.lucide.createIcons();
        } catch (err) {
            console.error('Translation failed:', err);
        }
    }

    async function translateResults() {
        const elements = [
            document.getElementById('risk-title'),
            document.getElementById('guidance-message'),
            document.getElementById('score-interpretation'),
            ...Array.from(document.querySelectorAll('#reason-list li')),
            ...Array.from(document.querySelectorAll('.cause-title')),
            ...Array.from(document.querySelectorAll('.cause-desc')),
            ...Array.from(document.querySelectorAll('#prevention-list li'))
        ];
        
        const texts = elements.map(el => el.textContent.trim());
        try {
            const translated = await callTranslateAPI(texts, currentLang);
            elements.forEach((el, i) => {
                el.textContent = translated[i];
            });
        } catch (err) {
            console.error('Result translation failed:', err);
        }
    }

    async function callTranslateAPI(texts, targetLang) {
        const cacheKey = `${targetLang}_${JSON.stringify(texts)}`;
        if (translationCache[cacheKey]) return translationCache[cacheKey];

        const prompt = `Translate the following array of strings into ${targetLang}. Return ONLY a JSON array of strings in the same order.
        Strings: ${JSON.stringify(texts)}`;

        const response = await ai.models.generateContent({
            model: "gemini-3-flash-preview",
            contents: prompt,
            config: { responseMimeType: "application/json" }
        });

        const result = JSON.parse(response.text);
        translationCache[cacheKey] = result;
        return result;
    }
});

