// Variáveis Globais do Escutômetro
window.tempoSessaoAtualEscutometro = window.tempoSessaoAtualEscutometro || 0;
window.escutometroIniciado = window.escutometroIniciado || false;

// Função Global de Salvamento
window.salvarProgressoAudio = async (segundosAdicionais) => {
    const db = window.db;
    const auth = window.authMethods.getAuth();
    const { doc, getDoc, updateDoc, setDoc, serverTimestamp } = window.fsMethods;
    const user = auth.currentUser;
    
    if (!user || segundosAdicionais <= 0) return;

    const hoje = new Date();
    const inicioSemana = new Date(hoje);
    inicioSemana.setDate(hoje.getDate() - hoje.getDay());
    inicioSemana.setHours(0, 0, 0, 0);
    const tempoID = inicioSemana.getTime();
    
    const docId = `${user.uid}_${tempoID}`;

    try {
        const docRef = doc(db, "metricas_estudo", docId);
        const docSnap = await getDoc(docRef);

        if (docSnap.exists()) {
            await updateDoc(docRef, {
                segundosOuvidos: (docSnap.data().segundosOuvidos || 0) + segundosAdicionais,
                ultimaAtualizacao: serverTimestamp()
            });
        } else {
            await setDoc(docRef, {
                alunoId: user.uid,
                tipo: "escutometro",
                dataInicioSemana: tempoID,
                segundosOuvidos: segundosAdicionais,
                ultimaAtualizacao: serverTimestamp()
            });
        }
        
        if (typeof window.atualizarInterfaceEscutometro === 'function') {
            window.atualizarInterfaceEscutometro(segundosAdicionais);
        }
    } catch (e) { console.error("Erro ao salvar progresso:", e); }
};

// Monitoramento Global de Áudio
if (!window.escutometroIniciado) {
    let timerEscutometro = null;
    const iniciarContagem = () => {
        if (timerEscutometro) return;
        timerEscutometro = setInterval(() => {
            window.tempoSessaoAtualEscutometro += 1;
            if (window.tempoSessaoAtualEscutometro >= 10) {
                window.salvarProgressoAudio(10);
                window.tempoSessaoAtualEscutometro = 0;
            }
        }, 1000);
    };
    const pararContagem = () => {
        clearInterval(timerEscutometro);
        timerEscutometro = null;
        if (window.tempoSessaoAtualEscutometro > 0) {
            window.salvarProgressoAudio(Math.floor(window.tempoSessaoAtualEscutometro));
            window.tempoSessaoAtualEscutometro = 0;
        }
    };

    setInterval(() => {
        document.querySelectorAll('audio').forEach(audio => {
            if (!audio.dataset.monitored) {
                if (audio.id !== 'player-aluno') {
                    audio.addEventListener('play', iniciarContagem);
                    audio.addEventListener('pause', pararContagem);
                    audio.addEventListener('ended', pararContagem);
                }
                audio.dataset.monitored = "true";
            }
        });
    }, 2000);
    window.escutometroIniciado = true;
}

window.Router.register('escutometroclm', async () => {
    const db = window.db;
    const { collection, getDocs, query, where } = window.fsMethods;
    const auth = window.authMethods.getAuth();

    let tempoTotalSemanAL = 0;

    const buscarDadosEscutometro = async (dataI, dataF) => {
        const user = auth.currentUser;
        if (!user) return;

        // Se as datas não forem passadas (primeiro carregamento), usa a semana atual
        if (!dataI || !dataF) {
            const hoje = new Date();
            dataI = new Date(hoje);
            dataI.setDate(hoje.getDate() - hoje.getDay());
            dataI.setHours(0, 0, 0, 0);
            
            dataF = new Date(hoje);
            dataF.setHours(23, 59, 59, 999);
        }

        const limiteI = dataI.getTime();
        const limiteF = dataF.getTime();

        const display = document.getElementById('tempo-escutometro-valor');
        if (display) display.innerText = "--:--:--";

        try {
            let totalSegundos = 0;

            // 1. Soma métricas avulsas no intervalo selecionado
            const qEsc = query(collection(db, "metricas_estudo"), where("alunoId", "==", user.uid));
            const snapEsc = await getDocs(qEsc);
            snapEsc.forEach(d => {
                const docData = d.data();
                if (docData.dataInicioSemana >= limiteI && docData.dataInicioSemana <= limiteF) {
                    totalSegundos += (docData.segundosOuvidos || 0);
                }
            });

            // 2. Soma atividades auditivas no intervalo selecionado
            const qResp = query(collection(db, "respostas_alunos"), where("alunoId", "==", user.uid));
            const snapResp = await getDocs(qResp);

            snapResp.forEach(d => {
                const data = d.data();
                if (data.tipo === "auditiva" && data.dataEntrega) {
                    const dataJS = data.dataEntrega.toDate ? data.dataEntrega.toDate() : new Date(data.dataEntrega.seconds * 1000);
                    const tempoEntrega = dataJS.getTime();
                    
                    if (tempoEntrega >= limiteI && tempoEntrega <= limiteF) {
                        const campoTempo = data.tempoAudio || data.tempoGasto || "00:00";
                        const partes = campoTempo.split(':').reverse().map(num => parseInt(num) || 0);
                        let segs = (partes[0] || 0) + ((partes[1] || 0) * 60) + ((partes[2] || 0) * 3600);
                        totalSegundos += segs;
                    }
                }
            });

            tempoTotalSemanAL = totalSegundos;
            renderizarEscutometro();
        } catch (e) { console.error("Erro ao buscar dados do Escutômetro:", e); }
    };

    window.atualizarInterfaceEscutometro = (segundosAdicionais) => {
        tempoTotalSemanAL += segundosAdicionais;
        renderizarEscutometro();
    };

    const renderizarEscutometro = () => {
        const total = Math.floor(tempoTotalSemanAL);
        const h = Math.floor(total / 3600);
        const m = Math.floor((total % 3600) / 60);
        const s = total % 60;
        
        const display = document.getElementById('tempo-escutometro-valor');
        if (display) display.innerText = `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    };

   setTimeout(() => {
        const inI = document.getElementById('data-inicio-esc');
        const inF = document.getElementById('data-fim-esc');
        
        if (inI && inF) {
            const hoje = new Date();
            const dom = new Date(hoje);
            dom.setDate(hoje.getDate() - hoje.getDay());
            
            inI.value = dom.toISOString().split('T')[0];
            inF.value = hoje.toISOString().split('T')[0];

            const dispararBusca = () => {
                const dI = new Date(inI.value + 'T00:00:00');
                const dF = new Date(inF.value + 'T23:59:59');
                buscarDadosEscutometro(dI, dF);
            };

            inI.addEventListener('change', dispararBusca);
            inF.addEventListener('change', dispararBusca);

            const btnReset = document.getElementById('btn-reset-semanal');
            if (btnReset) {
                btnReset.addEventListener('click', () => {
                    const hoje = new Date();
                    const dom = new Date(hoje);
                    dom.setDate(hoje.getDate() - hoje.getDay());
                    
                    inI.value = dom.toISOString().split('T')[0];
                    inF.value = hoje.toISOString().split('T')[0];
                    dispararBusca();
                });
            }

            dispararBusca();
        }
    }, 500);

    return `
    <style>
        .esc-view-wrapper { 
            padding: 10px; 
            font-family: 'Inter', sans-serif; 
            display: flex; 
            flex-direction: column; 
            align-items: center; 
            justify-content: flex-start; 
            min-height: 100%; 
            width: 100%; 
            box-sizing: border-box; 
        }
        .esc-main-circle { 
            width: 280px; 
            height: 280px; 
            max-width: 90vw;
            max-height: 90vw;
            border-radius: 50%; 
            background: #fff; 
            border: 10px solid #003058; 
            display: flex; 
            flex-direction: column; 
            align-items: center; 
            justify-content: center; 
            box-shadow: 0 15px 40px rgba(0,48,88,0.15); 
            margin: 20px 0 30px 0; 
            flex-shrink: 0;
        }
        .esc-timer-label { font-size: 11px; font-weight: 800; color: #94a3b8; text-transform: uppercase; letter-spacing: 2px; margin-bottom: 8px; }
        .esc-timer-display { font-size: 42px; font-weight: 900; color: #003058; font-variant-numeric: tabular-nums; line-height: 1; }
        .esc-timer-sub { 
            font-size: 12px; 
            font-weight: 600; 
            color: #64748b; 
            margin-top: 15px; 
            max-width: 180px; 
            text-align: center; 
            line-height: 1.4;
        }
        .esc-info-box { margin-top: 25px; background: #f8fafc; padding: 15px; border-radius: 12px; max-width: 400px; font-size: 12px; color: #64748b; line-height: 1.6; text-align: center; width: 100%; }
        
        @media (max-width: 768px) {
            .esc-info-box { margin-top: 0px; padding: 8px; font-size: 11px; } 
            .esc-filter-box { margin-bottom: 5px; padding: 10px; gap: 5px; }
            .esc-view-wrapper { justify-content: center; padding: 0px; }
            .esc-main-circle { margin: 5px 0 10px 0; transform: scale(0.95); }
            #btn-reset-semanal { margin-top: 2px; }
        }

        @media (min-width: 769px) { 
            .esc-main-circle { width: 320px; height: 320px; } 
            .esc-timer-display { font-size: 56px; } 
        }
    </style>
    <div class="esc-view-wrapper">
        <div class="esc-main-circle">
            <span class="esc-timer-label">Tempo de Audição</span>
            <div class="esc-timer-display" id="tempo-escutometro-valor">00:00:00</div>
            <div class="esc-timer-sub">O quanto de Inglês que você ouviu nessa semana</div>
        </div>
        <div class="esc-filter-box" style="margin-bottom: 20px; background: #f1f5f9; padding: 15px; border-radius: 16px; display: flex; flex-direction: column; gap: 10px; width: 100%; max-width: 400px;">
            <div style="display: flex; align-items: center; gap: 8px; color: #003058; font-weight: 800; font-size: 13px; margin-bottom: 5px;">
                <i class="fa-solid fa-calendar-days"></i> Filtrar Período
            </div>
            <div style="display: flex; gap: 10px; align-items: center;">
                <input type="date" id="data-inicio-esc" style="flex: 1; border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px; font-size: 12px; color: #003058; outline: none;">
                <span style="color: #94a3b8; font-weight: 800;">até</span>
                <input type="date" id="data-fim-esc" style="flex: 1; border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px; font-size: 12px; color: #003058; outline: none;">
            </div>
            <button id="btn-reset-semanal" style="width: 100%; background: #003058; color: #fff; border: none; border-radius: 8px; padding: 10px; font-weight: 800; font-size: 11px; cursor: pointer; transition: 0.2s; display: flex; align-items: center; justify-content: center; gap: 8px; margin-top: 5px;">
                <i class="fa-solid fa-rotate-left"></i>SEMANAL
            </button>
        </div>
        <div class="esc-info-box" style="margin-top: 25px; background: #f8fafc; padding: 15px; border-radius: 12px; max-width: 400px; font-size: 12px; color: #64748b; line-height: 1.6; text-align: center; width: 100%;">
            <i class="fa-solid fa-circle-info"></i><br>
            O tempo total inclui áudios ouvidos e atividades auditivas finalizadas na semana selecionada.
        </div>
    </div>`;
});