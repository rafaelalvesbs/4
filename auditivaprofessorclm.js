window.Router.register('auditivaprofessorclm', async () => {
    // Limpeza incondicional do cache de importação ao entrar na rota
    localStorage.removeItem('p4f_import_auditiva');

    // Função definitiva de limpeza (Agressiva contra cache do navegador)
    const forceResetFields = () => {
        const container = document.querySelector('.auditiva-container');
        if (!container) return;

        // Limpa TODOS os inputs, textareas e selects
        const elements = container.querySelectorAll('input, textarea, select');
        elements.forEach(el => {
            el.value = "";
            el.setAttribute('autocomplete', 'off');
            el.readOnly = false;
            el.style.background = "#f8fafc";
            if (el.tagName === 'SELECT') el.value = "A";
        });

        // Garante que o título e prazo fiquem limpos
        const tInput = document.getElementById('titulo-aud');
        const pInput = document.getElementById('prazo-aud');
        if (tInput) tInput.value = "";
        if (pInput) pInput.value = "";

        // Limpa os players de áudio e botões de upload
        const wrapperGeral = document.getElementById('audio-geral-wrapper-aud');
        const srcGeral = document.getElementById('audio-geral-src-aud');
        if (wrapperGeral) wrapperGeral.style.display = 'none';
        if (srcGeral) srcGeral.src = "";

        for (let i = 1; i <= 10; i++) {
            const wrapper = document.getElementById(`audio-wrapper-aud-${i}`);
            const src = document.getElementById(`audio-src-aud-${i}`);
            const btnUp = document.querySelector(`#content-aud-${i} .btn-icon-upload`);
            if (wrapper) wrapper.style.display = 'none';
            if (src) src.src = "";
            if (btnUp) btnUp.style.display = 'inline-flex';
        }
    };
    // BLOQUEIO MOBILE
    if (window.innerWidth < 1024) {
        return `
            <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; height: 80vh; text-align: center; padding: 30px; font-family: 'Inter', sans-serif;">
                <div style="background: #fff1f2; width: 70px; height: 70px; border-radius: 20px; display: flex; align-items: center; justify-content: center; margin-bottom: 20px; border: 2px solid #e11d48;">
                    <i class="fa-solid fa-laptop" style="color:#e11d48; font-size: 1.8rem;"></i>
                </div>
                <h2 style="color: #0f172a; font-weight: 800; margin-bottom: 12px; letter-spacing: -0.5px;">Painel Exclusivo para Desktop</h2>
                <p style="color: #64748b; max-width: 320px; line-height: 1.6; font-size: 0.95rem;">
                    A criação de atividades de <strong>Auditiva</strong> requer uma tela maior para melhor organização dos campos e visualização. Por favor, acesse através de um computador.
                </p>
                <button onclick="window.location.hash = '#home'" style="margin-top: 30px; padding: 14px 30px; background: #003058; color: white; border: none; border-radius: 12px; font-weight: 700; cursor: pointer; transition: 0.2s;">
                    Voltar ao Início
                </button>
            </div>
        `;
    }

    const db = window.db;
    const { 
        collection, getDocs, addDoc, doc, updateDoc, deleteDoc, 
        serverTimestamp, query, where, orderBy, getDoc 
    } = window.fsMethods;

    // --- VARIÁVEIS DE ESTADO ---
    let idEditandoAud = null;
    let enviadasCache = [];
    let recebidasCache = []; 
    let pendentesCache = [];
    let timeoutAutoSave = null;
    let paginaAtualEnviadas = 1;
    window.paginaAtualRecebidas = 1;
    window.paginaAtualPendentesAud = 1;
    const itensPorPagina = 6;

    // --- ALERTAS - Toast 
    window.mostrarToastSucessoAud = (mensagem) => {
        const toast = document.createElement('div');
        toast.className = 'toast-sucesso';
        toast.innerHTML = `<i class="fa-solid fa-circle-check"></i> ${mensagem}`;
        document.body.appendChild(toast);
        
        setTimeout(() => {
            toast.style.animation = 'slideIn 0.5s ease-in reverse';
            setTimeout(() => toast.remove(), 500);
        }, 3000);
    };

    window.closeAlertAud = () => { 
        const modal = document.getElementById('modal-alert-aud');
        if(modal) modal.style.display = 'none'; 
    };

    window.showConfirmAud = (titulo, mensagem, onConfirm) => {
        const modal = document.getElementById('modal-confirm-aud');
        document.getElementById('confirm-title-aud').innerText = titulo;
        document.getElementById('confirm-msg-aud').innerText = mensagem;
        modal.style.display = 'flex';
        window.pendingConfirmActionAud = async () => { 
            await onConfirm(); 
            modal.style.display = 'none'; 
        };
    };

    // --- AUTO SAVE ---
    window.triggerAutoSaveAud = () => {
        if (!idEditandoAud) return;
        clearTimeout(timeoutAutoSave);
        const statusElement = document.getElementById('save-status-aud');
        if(statusElement) statusElement.innerText = "Alterações pendentes...";
        timeoutAutoSave = setTimeout(async () => {
            await window.enviarAtividadeAuditiva(true);
            if(statusElement) { 
                statusElement.innerText = "Salvo!"; 
                setTimeout(() => { statusElement.innerText = ""; }, 2000); 
            }
        }, 2000);
    };

    // --- NAVEGAÇÃO ---
    window.switchMainTabAud = (tab) => {
        // Pausa todos os áudios antes de trocar de aba
        document.querySelectorAll('audio').forEach(audio => {
            audio.pause();
            audio.currentTime = 0;
        });

        document.querySelectorAll('.main-tab-btn-aud').forEach(btn => btn.classList.remove('active'));
        document.querySelectorAll('.tab-pane-aud').forEach(pane => pane.style.display = 'none');
        
        const btnAtivo = document.getElementById(`tab-btn-aud-${tab}`);
        const paneAtivo = document.getElementById(`pane-aud-${tab}`);
        
        if(btnAtivo) btnAtivo.classList.add('active');
        if(paneAtivo) paneAtivo.style.display = 'block';

        if(tab === 'enviadas') window.carregarAtividadesEnviadasAud();
        if(tab === 'recebidas') window.carregarRecebidasAud();
        if(tab === 'pendentes') window.carregarAlunosPendentesAud();
        
        if(tab !== 'criar') {
            idEditandoAud = null;
            const btnPub = document.querySelector('.btn-publish-aud');
            if(btnPub) btnPub.innerText = "PUBLICAR ATIVIDADE AUDITIVA";
        }
    };

    window.switchQuestaoAud = (num) => {
        document.querySelectorAll('.aud-btn-pill').forEach(btn => btn.classList.remove('active'));
        document.querySelectorAll('.aud-content-box').forEach(c => c.style.display = 'none');
        const targetBtn = document.getElementById(`btn-aud-${num}`);
        const targetContent = document.getElementById(`content-aud-${num}`);
        if(targetBtn) targetBtn.classList.add('active');
        if(targetContent) targetContent.style.display = 'block';
    };

    // --- PROCESSAMENTO DE ARQUIVOS ---
    window.handleAudioQuestao = async (input, n) => {
    if (input.files && input.files[0]) {
        const file = input.files[0];
        const statusElement = document.getElementById('save-status-aud');
        
        try {
            const modalUpload = document.getElementById('modal-upload-loading-aud');
            if (modalUpload) modalUpload.style.display = 'flex';
            
            const downloadURL = await window.uploadFile(file, 'audios_atividades');
            
            const player = document.getElementById(`audio-player-aud-${n}`);
            const source = document.getElementById(`audio-src-aud-${n}`);
            
            if (source && player) {
                source.src = downloadURL;
                player.load();
                document.getElementById(`audio-wrapper-aud-${n}`).style.display = 'block';
                if (modalUpload) modalUpload.style.display = 'none';
                window.triggerAutoSaveAud();
            }
        } catch (error) {
            console.error("Erro no upload:", error);
            if (statusElement) statusElement.innerText = "Erro no upload";
            alert("Falha ao enviar o áudio. Verifique sua conexão.");
        }
    }
};

    window.removerAudioQuestao = (n) => {
        const wrapper = document.getElementById(`audio-wrapper-aud-${n}`);
        const source = document.getElementById(`audio-src-aud-${n}`);
        if (wrapper && source) {
            wrapper.style.display = 'none';
            source.src = "";
            window.triggerAutoSaveAud();
        }
    };

    // --- SALVAMENTO E CARREGAMENTO ---
    window.enviarAtividadeAuditiva = async (isAutoSave = false) => {
        const semestreBtn = document.querySelector('#turma-pills-aud .btn-turma-pill.active');
        const titulo = document.getElementById('titulo-aud').value;
        const prazo = document.getElementById('prazo-aud').value;
        const btnPub = document.querySelector('.btn-publish-aud');
        const originalText = btnPub ? btnPub.innerHTML : "PUBLICAR ATIVIDADE AUDITIVA";

        if(!isAutoSave) {
            const hoje = new Date();
            hoje.setHours(0, 0, 0, 0);
            const dataSelecionada = new Date(prazo + 'T00:00:00');

            if(!semestreBtn || !titulo || !prazo) {
                return window.showAlertAud("Atenção", "Preencha o título, o prazo e selecione o semestre!", "error");
            }

            if(dataSelecionada < hoje) {
                return window.showAlertAud("Erro de Prazo", "Não é permitido selecionar uma data retroativa!", "error");
            }

            btnPub.disabled = true;
            btnPub.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> ENVIANDO...';
        }

        try {
            let questoes = [];
            for (let i = 1; i <= 10; i++) {
                const enunc = document.getElementById(`enunc-aud-${i}`).value.trim();
                const optA = document.getElementById(`opt-a-aud-${i}`).value.trim();
                const optB = document.getElementById(`opt-b-aud-${i}`).value.trim();
                const optC = document.getElementById(`opt-c-aud-${i}`).value.trim();
                const audioSrc = document.getElementById(`audio-src-aud-${i}`).src;

                const elAudioGeral = document.getElementById('audio-geral-src-aud');
                const temAudioGeral = elAudioGeral && elAudioGeral.src && elAudioGeral.src.startsWith('http') && !elAudioGeral.src.includes(window.location.hostname);

                // Verifica se a questão tem QUALQUER texto preenchido
                const temTexto = enunc !== "" || optA !== "" || optB !== "" || optC !== "";
                // Verifica se existe um link de áudio específico para esta questão
                const temAudioQuestao = audioSrc && audioSrc.startsWith('http') && !audioSrc.includes(window.location.hostname);

                if (temTexto || temAudioQuestao) {
                    if (!isAutoSave) {
                        // Se não tem áudio geral E não tem áudio específico, avisa que falta áudio
                        if (!temAudioGeral && !temAudioQuestao) {
                            btnPub.disabled = false;
                            btnPub.innerHTML = originalText;
                            return window.showAlertAud("Questão " + i, `A questão ${i} precisa de um áudio específico ou você deve enviar um Áudio Geral para a atividade.`, "error");
                        }
                        // Se tem áudio mas não tem texto
                        if (!temTexto) {
                            btnPub.disabled = false;
                            btnPub.innerHTML = originalText;
                            return window.showAlertAud("Questão " + i, `Preencha o enunciado e as opções da questão ${i}.`, "error");
                        }
                    }

                    questoes.push({
                        enunciado: enunc,
                        opcoes: { A: optA, B: optB, C: optC },
                        correta: document.getElementById(`correct-aud-${i}`).value,
                        audioQuestao: temAudioQuestao ? audioSrc : ""
                    });
                }
            }

            if(!isAutoSave && questoes.length === 0) {
                btnPub.disabled = false;
                btnPub.innerHTML = originalText;
                return window.showAlertAud("Atenção", "Adicione pelo menos uma questão!", "error");
            }

            const authInstancia = window.auth || (window.authMethods && window.authMethods.getAuth ? window.authMethods.getAuth() : null);
            const currentUser = authInstancia ? authInstancia.currentUser : null;

            if (!currentUser) {
                if(!isAutoSave) window.showAlertAud("Erro", "Usuário não autenticado. Recarregue a página.", "error");
                return;
            }

const srcGeral = document.getElementById('audio-geral-src-aud');
            let linkAudioGeralValido = "";
            
            if (srcGeral && srcGeral.src && srcGeral.src.startsWith('http') && !srcGeral.src.includes(window.location.hostname)) {
                linkAudioGeralValido = srcGeral.src;
            }

            const scriptTexto = document.getElementById('script-texto-aud')?.value || "";
            const dados = {
                tipo: 'auditiva',
                titulo: titulo.trim(),
                semestre: semestreBtn ? semestreBtn.dataset.nome : "",
                prazo: prazo,
                audioGeral: linkAudioGeralValido,
                scriptAudio: scriptTexto,
                questoes: questoes,
                dataEnvio: serverTimestamp(),
                professorResponsavelId: currentUser.uid
            };
            if(idEditandoAud) {
                await updateDoc(doc(db, "atividades_enviadas", idEditandoAud), dados);
                if(!isAutoSave) { 
                    window.mostrarToastSucessoAud("Atividade atualizada!"); 
                    window.switchMainTabAud('enviadas'); 
                }
            } else if(!isAutoSave) {
                const ref = await addDoc(collection(db, "atividades_enviadas"), dados);
                idEditandoAud = ref.id;
                window.mostrarToastSucessoAud("Publicado com sucesso!");
                window.switchMainTabAud('enviadas');
            }
        } catch (e) { 
            console.error("Erro ao salvar:", e); 
            if(!isAutoSave) window.showAlertAud("Erro", "Falha ao salvar a atividade no banco de dados.", "error"); 
        } finally {
            if(!isAutoSave && btnPub) {
                btnPub.disabled = false;
                btnPub.innerHTML = originalText;
            }
        }
    };

    // --- CARREGAMENTO ENVIADAS (LAYOUT FINAL - DATA AO LADO DO BOTÃO) ---
    window.paginaAtualEnviadas = 1;
    window.carregarAtividadesEnviadasAud = async () => {
        const containerBase = document.getElementById('lista-enviadas-aud');
        if(!containerBase) return;

        if (!document.getElementById('filtro-enviadas-aud-turma')) {
            containerBase.innerHTML = `
                <div id="container-filtro-enviadas-aud" style="display: flex; justify-content: flex-end; align-items: center; gap: 12px; margin-bottom: 15px; padding: 0 15px;">
                    <label class="label-sutil" style="margin:0;">Semestre:</label>
                    <select id="filtro-enviadas-aud-turma" class="input-premium" style="width:180px; margin:0; height:32px; font-size:11px;" onchange="window.carregarAtividadesEnviadasAud()">
                        <option value="todos">TODOS OS SEMESTRES</option>
                    </select>
                </div>
                <div id="lista-enviadas-aud-dados"></div>`;
        }

        const containerDados = document.getElementById('lista-enviadas-aud-dados');
        const fTurma = document.getElementById('filtro-enviadas-aud-turma');
        const fTitulo = document.getElementById('filtro-enviadas-aud-titulo');

        containerDados.innerHTML = `
            <div class="p4f-loader-wrapper">
                <div class="p4f-loader-ring"></div>
                <p class="p4f-loader-text-modern">Buscando atividades...</p>
            </div>`;

        try {
            const auth = window.authMethods?.getAuth() || window.auth;
            if (!auth?.currentUser) return;

            const q = query(collection(db, "atividades_enviadas"), where("tipo", "==", "auditiva"), where("professorResponsavelId", "==", auth.currentUser.uid));
            const snap = await getDocs(q);
            let todasEnviadas = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            todasEnviadas.sort((a,b) => (b.dataEnvio?.seconds || 0) - (a.dataEnvio?.seconds || 0));

            // Sincronização do filtro de Semestre
            const valTurma = fTurma.value;
            fTurma.innerHTML = '<option value="todos">TODOS OS SEMESTRES</option>';
            [...new Set(todasEnviadas.map(r => r.semestre))].filter(Boolean).sort().forEach(t => {
                const opt = document.createElement('option');
                opt.value = t; opt.innerText = t;
                if(t === valTurma) opt.selected = true;
                fTurma.appendChild(opt);
            });

            enviadasCache = todasEnviadas.filter(r => {
                return fTurma.value === "todos" || r.semestre === fTurma.value;
            });

            if (enviadasCache.length === 0) {
                containerDados.innerHTML = '<p style="padding:20px; text-align:center; color:#94a3b8;">Nenhuma atividade encontrada.</p>';
                return;
            }

            const itensPorPagina = 8;
            const totalPaginas = Math.ceil(enviadasCache.length / itensPorPagina);
            const exibidos = enviadasCache.slice((window.paginaAtualEnviadas - 1) * itensPorPagina, window.paginaAtualEnviadas * itensPorPagina);

            let htmlLista = exibidos.map(data => {
                const prazoFmt = data.prazo ? data.prazo.split('-').reverse().join('/') : '--/--/----';
                return `
                <div class="card-premium-list" style="margin-bottom:10.5px; padding:0 15px; border-left:4px solid #003058; background:#fff; border-radius:8px; display:flex; align-items:center; box-shadow: 0 2px 4px rgba(0,0,0,0.05); height: 45px; box-sizing: border-box;">
                    <div style="flex: 2; display: flex; align-items: center; gap: 10px; overflow: hidden;">
                        <i class="fa-solid fa-paper-plane" style="color: #003058; font-size: 20px; flex-shrink: 0;"></i>
                        <span style="color: #003058; font-size: 11px; font-weight: 800; white-space: nowrap;">${data.semestre || ''}</span>
                        <h3 style="margin:0; color:#003058; font-size:12px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; text-transform: uppercase; font-weight: 800;">${data.titulo}</h3>
                    </div>
                    <div style="flex: 1; text-align:center; font-size:11px; color:#94a3b8; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; padding:0 5px;">ATIVIDADE AUDITIVA</div>
                    <div style="flex: 1.8; display: flex; justify-content: flex-end; align-items: center; gap:12px;">
                        <div style="display: flex; flex-direction: column; align-items: flex-end; line-height: 1.1;">
                            <span style="font-size: 9px; color: #64748b; font-weight: 800; text-transform: uppercase;">PRAZO</span>
                            <span style="font-size: 10px; color: #94a3b8; font-weight: 600;">${prazoFmt}</span>
                        </div>
                        <div style="display: flex; gap: 5px; flex-shrink: 0;">
                            <button onclick="window.visualizarAtividadeAud('${data.id}')" title="Visualizar" style="background:#f1f5f9; color:#003058; border:none; border-radius:6px; width:30px; height:28px; cursor:pointer; display: flex; align-items: center; justify-content: center;"><i class="fa-solid fa-eye" style="font-size: 12px;"></i></button>
                            <button onclick="window.prepararEdicaoAuditiva('${data.id}')" title="Editar" style="background:#f1f5f9; color:#003058; border:none; border-radius:6px; width:30px; height:28px; cursor:pointer; display: flex; align-items: center; justify-content: center;"><i class="fa-solid fa-pen-to-square" style="font-size: 12px;"></i></button>
                            <button onclick="window.excluirAtividadeAud('${data.id}')" title="Excluir" style="background:#fee2e2; color:#ef4444; border:none; border-radius:6px; width:30px; height:28px; cursor:pointer; display: flex; align-items: center; justify-content: center;"><i class="fa-solid fa-trash-can" style="font-size: 12px;"></i></button>
                        </div>
                    </div>
                </div>`;
            }).join('');

            let htmlPaginacao = '';
            if (totalPaginas > 1) {
                htmlPaginacao = `<div style="display:flex; justify-content:center; align-items:center; gap:8px; margin-top:20px; margin-bottom:20px;">
                    <button onclick="if(window.paginaAtualEnviadas > 1) window.irParaPaginaEnviadasAud(${window.paginaAtualEnviadas - 1})" 
                        style="width:40px; height:40px; border-radius:10px; border:1px solid #e2e8f0; background:white; cursor:pointer; display:flex; align-items:center; justify-content:center;">
                        <i class="fa-solid fa-chevron-left" style="color:#64748b;"></i>
                    </button>`;
                
                let inicio = Math.max(1, window.paginaAtualEnviadas - 5);
                let fim = Math.min(totalPaginas, inicio + 9);
                if (fim - inicio < 9) inicio = Math.max(1, fim - 9);

                for (let i = inicio; i <= fim; i++) {
                    const ativa = (i === window.paginaAtualEnviadas);
                    htmlPaginacao += `
                        <button onclick="window.irParaPaginaEnviadasAud(${i})" 
                            style="width:40px; height:40px; border-radius:10px; border:1px solid ${ativa ? '#003058' : '#e2e8f0'}; 
                            background:${ativa ? '#003058' : 'white'}; color:${ativa ? 'white' : '#64748b'}; 
                            font-weight:700; cursor:pointer;">${i}</button>`;
                }

                htmlPaginacao += `
                    <button onclick="if(window.paginaAtualEnviadas < ${totalPaginas}) window.irParaPaginaEnviadasAud(${window.paginaAtualEnviadas + 1})" 
                        style="width:40px; height:40px; border-radius:10px; border:1px solid #e2e8f0; background:white; cursor:pointer; display:flex; align-items:center; justify-content:center;">
                        <i class="fa-solid fa-chevron-right" style="color:#64748b;"></i>
                    </button></div>`;
            }

                containerDados.innerHTML = htmlLista + htmlPaginacao;
        } catch (e) { 
            console.error(e);
            containerDados.innerHTML = '<p style="padding:15px; color:red; text-align:center;">Erro ao carregar dados.</p>'; 
        }
    };

window.irParaPaginaEnviadasAud = (num) => { window.paginaAtualEnviadas = num; window.carregarAtividadesEnviadasAud(); };
    window.closeViewDetailsAud = () => {
        const modal = document.getElementById('modal-view-details-aud');
        if(modal) {
            modal.querySelectorAll('audio').forEach(a => { a.pause(); a.currentTime = 0; });
            modal.style.display = 'none';
        }
    };

   window.visualizarAtividadeAud = (id) => {
        const item = enviadasCache.find(atv => atv.id === id);
        if (!item) return;

        const modal = document.getElementById('modal-view-details-aud');
        const content = document.getElementById('view-body-aud');
        const titleEl = document.getElementById('view-title-aud');

        const modalContent = modal.querySelector('.modal-aud-content');
        modalContent.style.maxWidth = "950px";
        modalContent.style.width = "90%";
        titleEl.innerText = item.titulo.toUpperCase();

        let questoesReveladas = {};

        const renderContent = (showAll = false) => {
            const scrollPos = content.querySelector('.scroll-pane-aud') ? content.querySelector('.scroll-pane-aud').scrollTop : 0;

            let questHtml = item.questoes.map((q, i) => {
                const isVisible = showAll || questoesReveladas[i];

                return `
                    <div style="background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 20px; margin-bottom: 16px; box-shadow: 0 2px 4px rgba(0,0,0,0.02);">
                        <div style="display: flex; gap: 20px; flex-wrap: wrap; align-items: flex-start;">
                            <div style="flex: 1; min-width: 250px;">
                                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px;">
                                    <span style="display: inline-block; padding: 2px 10px; background: #003058; color: #fff; border-radius: 6px; font-size: 11px; font-weight: 800;">QUESTÃO ${i + 1}</span>
                                    <button onclick="window.toggleRevelarGabaritoAud(${i})" style="border:none; background:none; cursor:pointer; color: ${isVisible ? '#003058' : '#cbd5e1'}; font-size: 16px; transition: 0.3s;" title="Revelar Gabarito">
                                        <i class="fa-solid ${isVisible ? 'fa-eye' : 'fa-eye-slash'}"></i>
                                    </button>
                                </div>
                                <p style="font-weight: 600; color: #1e293b; font-size: 16px; line-height: 1.6; margin-bottom: 20px;">${q.enunciado}</p>
                                
                                <div style="display: grid; gap: 10px;">
                                    ${['A', 'B', 'C'].map(opt => {
                                        const isCorrect = q.correta === opt;
                                        const highlight = isVisible && isCorrect;
                                        return `
                                            <div style="display: flex; align-items: center; gap: 12px; padding: 12px 16px; border-radius: 12px; font-size: 14px; border: 1px solid ${highlight ? '#003058' : '#f1f5f9'}; background: ${highlight ? '#f0f7ff' : '#fff'}; transition: 0.2s;">
                                                <span style="font-weight: 800; color: ${highlight ? '#003058' : '#94a3b8'}; width: 20px;">${opt})</span>
                                                <span style="color: ${highlight ? '#003058' : '#475569'}; font-weight: ${highlight ? '700' : '400'};">${q.opcoes[opt]}</span>
                                                ${highlight ? '<i class="fa-solid fa-circle-check" style="margin-left: auto; color: #003058;"></i>' : ''}
                                            </div>
                                        `;
                                    }).join('')}
                                </div>
                            </div>

                           ${!item.audioGeral && q.audioQuestao ? `
                            <div style="width: 280px; background: #f8fafc; padding: 15px; border-radius: 14px; border: 1px dashed #cbd5e1;">
                                <label style="display:block; font-size:10px; font-weight:800; color:#94a3b8; margin-bottom:10px; text-transform:uppercase; letter-spacing:1px;">Player de Áudio:</label>
                                <audio controls style="width:100%; height:35px;"><source src="${q.audioQuestao}"></audio>
                                <div style="margin-top:10px; display:flex; align-items:center; gap:5px; color:#64748b; font-size:11px; font-weight:600;">
                                    <i class="fa-solid fa-headphones"></i> Question Audio ${i+1}
                                </div>
                            </div>
                            ` : ''}
                        </div>
                    </div>
                `;
            }).join('');

            content.innerHTML = `
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 25px; border-bottom: 2px solid #f1f5f9; padding-bottom: 15px;">
                    <div>
                        <h2 style="font-size: 22px; color: #003058; font-weight: 800; margin: 0; letter-spacing: -0.5px;">${item.titulo}</h2>
                        <span style="font-size: 12px; color: #64748b; font-weight: 600;"><i class="fa-solid fa-layer-group"></i> ${item.semestre} | <i class="fa-solid fa-calendar"></i> Prazo: ${item.prazo ? item.prazo.split('-').reverse().join('/') : '--/--'}</span>
                    </div>
                    
                    <div style="display: flex; align-items: center; gap: 12px; background: #f1f5f9; padding: 8px 16px; border-radius: 30px; border: 1px solid #e2e8f0;">
                        <span style="font-size: 11px; font-weight: 800; color: #003058; text-transform: uppercase;">Gabarito Total</span>
                        <label class="switch-aud" style="position: relative; display: inline-block; width: 40px; height: 22px; cursor:pointer;">
                            <input type="checkbox" id="toggle-answers-aud" ${showAll ? 'checked' : ''} style="opacity: 0; width: 0; height: 0;">
                            <span class="slider-aud" style="position: absolute; inset: 0; background-color: #cbd5e1; transition: .4s; border-radius: 34px;"></span>
                        </label>
                    </div>
                </div>

                ${item.audioGeral ? `
                <div style="background: #fff9f2; padding: 15px; border-radius: 12px; border: 1px solid #f59e0b; margin-bottom: 20px; display: flex; align-items: center; gap: 15px;">
                    <div style="background: #f59e0b; color: white; width: 40px; height: 40px; border-radius: 10px; display: flex; align-items: center; justify-content: center; font-size: 18px;">
                        <i class="fa-solid fa-headphones"></i>
                    </div>
                    <div style="flex: 1;">
                        <label style="display: block; font-size: 10px; font-weight: 800; color: #b45309; text-transform: uppercase; margin-bottom: 5px;">Áudio Geral da Atividade:</label>
                        <audio controls style="width: 100%; height: 30px;"><source src="${item.audioGeral}"></audio>
                    </div>
                </div>
                ` : ''}

                <div class="scroll-pane-aud" style="max-height: 65vh; overflow-y: auto; padding-right: 10px;">
                    ${questHtml}
                </div>

                <style>
                    .switch-aud input:checked + .slider-aud { background-color: #003058; }
                    .slider-aud:before { position: absolute; content: ""; height: 16px; width: 16px; left: 3px; bottom: 3px; background-color: white; transition: .4s; border-radius: 50%; }
                    .switch-aud input:checked + .slider-aud:before { transform: translateX(18px); }
                </style>
            `;

            if (content.querySelector('.scroll-pane-aud')) content.querySelector('.scroll-pane-aud').scrollTop = scrollPos;

            document.getElementById('toggle-answers-aud').addEventListener('change', (e) => {
                renderContent(e.target.checked);
            });
        };

        window.toggleRevelarGabaritoAud = (index) => {
            questoesReveladas[index] = !questoesReveladas[index];
            const isAllChecked = document.getElementById('toggle-answers-aud').checked;
            renderContent(isAllChecked);
        };

        renderContent(false);
        modal.style.display = 'flex';
    };

    window.prepararEdicaoAuditiva = (id) => {
        const item = enviadasCache.find(atv => atv.id === id);
        if(!item) return;
        idEditandoAud = id;
        window.switchMainTabAud('criar');
        document.getElementById('titulo-aud').value = item.titulo || "";
        document.getElementById('prazo-aud').value = item.prazo || "";
        
        // Carrega o Áudio Geral na edição
        const wrapperGeral = document.getElementById('audio-geral-wrapper-aud');
        const srcGeral = document.getElementById('audio-geral-src-aud');
        const playerGeral = document.getElementById('audio-geral-player-aud');
        
        if (item.audioGeral) {
            srcGeral.src = item.audioGeral;
            playerGeral.load();
            wrapperGeral.style.display = 'flex';
        } else {
            wrapperGeral.style.display = 'none';
            srcGeral.src = "";
        }
        
        document.querySelectorAll('#turma-pills-aud .btn-turma-pill').forEach(btn => {
            btn.classList.remove('active');
            if(btn.dataset.nome === item.semestre) btn.classList.add('active');
        });

        for(let n=1; n<=10; n++) {
            const q = item.questoes && item.questoes[n-1] ? item.questoes[n-1] : null;
            const enunc = document.getElementById(`enunc-aud-${n}`);
            const wrapper = document.getElementById(`audio-wrapper-aud-${n}`);
            const source = document.getElementById(`audio-src-aud-${n}`);
            const player = document.getElementById(`audio-player-aud-${n}`);

            if(q) {
                enunc.value = q.enunciado || "";
                document.getElementById(`opt-a-aud-${n}`).value = q.opcoes.A || "";
                document.getElementById(`opt-b-aud-${n}`).value = q.opcoes.B || "";
                document.getElementById(`opt-c-aud-${n}`).value = q.opcoes.C || "";
                document.getElementById(`correct-aud-${n}`).value = q.correta || "A";
                
                if(q.audioQuestao) {
                    source.src = q.audioQuestao;
                    player.load();
                    wrapper.style.display = 'block';
                } else {
                    wrapper.style.display = 'none';
                    source.src = "";
                }
            } else {
                enunc.value = "";
                document.getElementById(`opt-a-aud-${n}`).value = "";
                document.getElementById(`opt-b-aud-${n}`).value = "";
                document.getElementById(`opt-c-aud-${n}`).value = "";
                wrapper.style.display = 'none';
                source.src = "";
            }
        }
        document.querySelector('.btn-publish-aud').innerText = "ATUALIZAR ATIVIDADE AUDITIVA";
    };

    window.excluirAtividadeAud = (id) => {
        window.showConfirmAud("Excluir?", "Apagar permanentemente?", async () => {
            try {
                await deleteDoc(doc(db, "atividades_enviadas", id));
                await window.carregarAtividadesEnviadasAud();
            } catch(e) { console.error(e); }
        });
    };

  window.paginaAtualRecebidas = 1;
    window.carregarRecebidasAud = async () => {
        const containerBase = document.getElementById('pane-aud-recebidas');
        
        if (!document.getElementById('filtro-recebidas-aud-turma')) {
            containerBase.innerHTML = `
                <div id="container-filtro-recebidas-aud" style="display: flex; justify-content: flex-end; align-items: center; gap: 12px; margin-bottom: 3px; padding: 0 15px; margin-top: -12px;">
                    <label class="label-sutil" style="margin:0;">Turma:</label>
                    <select id="filtro-recebidas-aud-turma" class="input-premium" style="width:140px; margin:0; height:32px; font-size:11px;" onchange="window.carregarRecebidasAud()">
                        <option value="todos">TODAS AS TURMAS</option>
                    </select>
                    <label class="label-sutil" style="margin:0;">Aluno:</label>
                    <select id="filtro-recebidas-aud-aluno" class="input-premium" style="width:140px; margin:0; height:32px; font-size:11px;" onchange="window.carregarRecebidasAud()">
                        <option value="todos">TODOS OS ALUNOS</option>
                    </select>
                    <label class="label-sutil" style="margin:0;">Atividade:</label>
                    <select id="filtro-recebidas-aud-titulo" class="input-premium" style="width:160px; margin:0; height:32px; font-size:11px;" onchange="window.carregarRecebidasAud()">
                        <option value="todos">TODAS AS ATIVIDADES</option>
                    </select>
                </div>
                <div id="lista-recebidas-aud-dados"></div>`;
        }

        const containerDados = document.getElementById('lista-recebidas-aud-dados');
        if (event && event.type === 'change') window.paginaAtualRecebidas = 1;

        containerDados.innerHTML = `
            <div class="p4f-loader-wrapper">
                <div class="p4f-loader-ring"></div>
                <p class="p4f-loader-text-modern">Buscando atividades...</p>
            </div>`;

        try {
            const { onSnapshot } = window.fsMethods;
            const auth = window.authMethods.getAuth();
            const userAtual = auth.currentUser;

            const qTurmas = query(collection(db, "turmas"), where("professorResponsavelId", "==", userAtual.uid));
            const snapTurmas = await getDocs(qTurmas);
            const senhasTurmas = snapTurmas.docs.map(t => t.data().senha);
            const infoTurmasMap = {};
            snapTurmas.forEach(d => {
                const dt = d.data();
                infoTurmasMap[dt.senha] = dt.nomeCustomizado || dt.nome || dt.senha;
            });

            const q = query(collection(db, "respostas_alunos"), where("tipo", "==", "auditiva"));

            if (window.unsubscribeRecebidasAud) window.unsubscribeRecebidasAud();

            window.unsubscribeRecebidasAud = onSnapshot(q, async (snapshot) => {
                const promessas = snapshot.docs.map(async (d) => {
                    const data = d.data();
                    if (!senhasTurmas.includes(data.turma)) return null;
                    const alunoDoc = await getDoc(doc(db, "usuarios", data.alunoId));
                    return { 
                        id: d.id, 
                        nomeAluno: alunoDoc.exists() ? alunoDoc.data().nome : "Aluno", 
                        turmaExibicao: infoTurmasMap[data.turma] || data.turma, 
                        ...data 
                    };
                });

                const resultadosTodos = (await Promise.all(promessas)).filter(r => r !== null);
                const fTurma = document.getElementById('filtro-recebidas-aud-turma');
                const fAluno = document.getElementById('filtro-recebidas-aud-aluno');
                const fTitulo = document.getElementById('filtro-recebidas-aud-titulo');

                const selTurma = fTurma.value;
                fTurma.innerHTML = '<option value="todos">TODAS AS TURMAS</option>';
                [...new Set(resultadosTodos.map(r => r.turmaExibicao))].sort().forEach(t => {
                    const opt = document.createElement('option');
                    opt.value = t; opt.innerText = t;
                    if(t === selTurma) opt.selected = true;
                    fTurma.appendChild(opt);
                });

                const selAluno = fAluno.value;
                fAluno.innerHTML = '<option value="todos">TODOS OS ALUNOS</option>';
                const filtradosParaAluno = resultadosTodos.filter(r => fTurma.value === "todos" || r.turmaExibicao === fTurma.value);
                [...new Set(filtradosParaAluno.map(r => r.nomeAluno))].sort().forEach(a => {
                    const opt = document.createElement('option');
                    opt.value = a; opt.innerText = a.toUpperCase();
                    if(a === selAluno) opt.selected = true;
                    fAluno.appendChild(opt);
                });

                const selTitulo = fTitulo.value;
                fTitulo.innerHTML = '<option value="todos">TODAS AS ATIVIDADES</option>';
                const filtradosParaTitulo = filtradosParaAluno.filter(r => fAluno.value === "todos" || r.nomeAluno === fAluno.value);
                [...new Set(filtradosParaTitulo.map(r => r.titulo))].sort().forEach(t => {
                    const opt = document.createElement('option');
                    opt.value = t; opt.innerText = t.toUpperCase();
                    if(t === selTitulo) opt.selected = true;
                    fTitulo.appendChild(opt);
                });

                recebidasCache = resultadosTodos.filter(r => {
                    return (fTurma.value === "todos" || r.turmaExibicao === fTurma.value) &&
                           (fAluno.value === "todos" || r.nomeAluno === fAluno.value) &&
                           (fTitulo.value === "todos" || r.titulo === fTitulo.value);
                }).sort((a, b) => (b.dataEntrega?.seconds || 0) - (a.dataEntrega?.seconds || 0));

                if (recebidasCache.length === 0) {
                    containerDados.innerHTML = '<p style="padding:40px; text-align:center; color:#94a3b8; font-weight:700;">NENHUMA RESPOSTA ENCONTRADA.</p>';
                    return;
                }

                const itensPagina = 8;
                const totalPaginas = Math.ceil(recebidasCache.length / itensPagina);
                const inicio = (window.paginaAtualRecebidas - 1) * itensPagina;
                const exibidos = recebidasCache.slice(inicio, inicio + itensPagina);

                let htmlLista = exibidos.map(data => {
                    const dt = data.dataEntrega?.seconds ? new Date(data.dataEntrega.seconds * 1000) : null;
                    const dataFormatada = dt ? dt.toLocaleDateString('pt-BR') : '--/--/--';
                    const horaFormatada = dt ? dt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '--:--';

                    return `
                    <div class="card-premium-list" style="margin-bottom:10.5px; padding:0 15px; border-left:4px solid #10b981; background:#fff; border-radius:8px; display:flex; align-items:center; box-shadow: 0 2px 4px rgba(0,0,0,0.05); height: 45px; box-sizing: border-box;">
                        <div style="flex: 2; display: flex; align-items: center; gap: 10px; overflow: hidden;">
                            <i class="fa-solid fa-face-smile" style="color: #10b981; font-size: 22px; flex-shrink: 0;"></i>
                            <span style="color: #003058; font-size: 11px; font-weight: 800; white-space: nowrap;">${data.turmaExibicao || ''}</span>
                            <h3 style="margin:0; color:#003058; font-size:12px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; text-transform: uppercase;">${data.nomeAluno}</h3>
                        </div>
                        <div style="flex: 1; text-align:center; font-size:11px; color:#94a3b8; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; padding:0 5px;">${data.titulo}</div>
                        <div style="flex: 2.2; display: flex; justify-content: flex-end; align-items: center; gap:10px;">
                            <div style="display: flex; flex-direction: column; align-items: flex-end; line-height: 1.1;">
                                <span style="font-size: 9px; color: #64748b; font-weight: 700;">${dataFormatada}</span>
                                <span style="font-size: 9px; color: #94a3b8; font-weight: 600;">${horaFormatada}</span>
                            </div>
                            <span style="font-size:11px; padding:4px 12px; background:#10b981; color:white; border-radius:6px; font-weight:800; white-space:nowrap;">NOTA: ${data.nota}</span>
                        </div>
                    </div>`;
                }).join('');

                let htmlPaginacao = '';
                if (totalPaginas > 1) {
                    htmlPaginacao = `<div style="display:flex; justify-content:center; align-items:center; gap:8px; margin-top:20px; margin-bottom:20px;">
                        <button onclick="if(window.paginaAtualRecebidas > 1) window.irParaPaginaRecebidasAud(${window.paginaAtualRecebidas - 1})" 
                            style="width:40px; height:40px; border-radius:10px; border:1px solid #e2e8f0; background:white; cursor:pointer; display:flex; align-items:center; justify-content:center;">
                            <i class="fa-solid fa-chevron-left" style="color:#64748b;"></i>
                        </button>`;
                    
                    const maxVisible = 10;
                    let startPage = Math.max(1, window.paginaAtualRecebidas - Math.floor(maxVisible / 2));
                    let endPage = startPage + maxVisible - 1;

                    if (endPage > totalPaginas) {
                        endPage = totalPaginas;
                        startPage = Math.max(1, endPage - maxVisible + 1);
                    }

                    for (let i = startPage; i <= endPage; i++) {
                        const ativa = (i === window.paginaAtualRecebidas);
                        htmlPaginacao += `
                            <button onclick="window.irParaPaginaRecebidasAud(${i})" 
                                style="width:40px; height:40px; border-radius:10px; border:1px solid ${ativa ? '#003058' : '#e2e8f0'}; 
                                background:${ativa ? '#003058' : 'white'}; color:${ativa ? 'white' : '#64748b'}; 
                                font-weight:700; cursor:pointer; display:flex; align-items:center; justify-content:center;">
                                ${i}
                            </button>`;
                    }

                    htmlPaginacao += `
                        <button onclick="if(window.paginaAtualRecebidas < ${totalPaginas}) window.irParaPaginaRecebidasAud(${window.paginaAtualRecebidas + 1})" 
                            style="width:40px; height:40px; border-radius:10px; border:1px solid #e2e8f0; background:white; cursor:pointer; display:flex; align-items:center; justify-content:center;">
                            <i class="fa-solid fa-chevron-right" style="color:#64748b;"></i>
                        </button></div>`;
                }

                containerDados.innerHTML = htmlLista + htmlPaginacao;
            });

        } catch (e) { 
            console.error(e);
            containerDados.innerHTML = '<p style="padding:15px; color:red; text-align:center;">Erro ao carregar entregas.</p>';
        }
    };

    window.irParaPaginaRecebidasAud = (num) => {
        window.paginaAtualRecebidas = num;
        window.carregarRecebidasAud();
    };

    window.carregarAlunosPendentesAud = async () => {
        const container = document.getElementById('lista-pendentes-aud-content');
        if (!container) return;
        container.innerHTML = `<div class="p4f-loader-wrapper"><div class="p4f-loader-ring"></div><p class="p4f-loader-text-modern">Buscando pendências...</p></div>`;
        try {
            const userAtual = window.authMethods.getAuth().currentUser;
            if (!userAtual) return;
            
            const qTurmas = query(collection(db, "turmas"), where("professorResponsavelId", "==", userAtual.uid));
            const snapTurmas = await getDocs(qTurmas);
            const turmasProf = [];
            snapTurmas.forEach(d => {
                const data = d.data();
                turmasProf.push({ 
                    id: d.id, 
                    senha: data.senha, 
                    semestreOriginal: data.semestre, 
                    nomeExibicao: (data.nomeCustomizado || data.nome || data.senha).toUpperCase() 
                });
            });

            const qPropostas = query(collection(db, "atividades_enviadas"), where("professorResponsavelId", "==", userAtual.uid), where("tipo", "==", "auditiva"));
            const snapPropostas = await getDocs(qPropostas);
            const propostasProf = [];
            snapPropostas.forEach(d => propostasProf.push({ id: d.id, ...d.data() }));

            window.renderizarInterfacePendentesAud(turmasProf, propostasProf);
        } catch (e) { 
            console.error(e);
            container.innerHTML = '<p style="color:red; padding:20px;">Erro ao carregar.</p>'; 
        }
    };

   window.renderizarInterfacePendentesAud = (turmas, propostas) => {
        const container = document.getElementById('lista-pendentes-aud-content');
        container.innerHTML = `
            <div id="container-filtro-pendentes-aud" style="display: flex; justify-content: flex-end; align-items: center; gap: 12px; padding: 0 15px; margin-top: 15px; margin-bottom: 20px;">
                <label class="label-sutil" style="margin:0;">Turma:</label>
                <select id="filtro-pendentes-turma-aud" class="input-premium" style="width:160px; margin:0; height:32px; font-size:11px;">
                    <option value="todos" selected>TODAS AS TURMAS</option>
                    ${turmas.map(t => `<option value="${t.senha}">${t.nomeExibicao}</option>`).join('')}
                </select>
                <label class="label-sutil" style="margin:0;">Atividade:</label>
                <select id="filtro-pendentes-titulo-aud" class="input-premium" style="width:200px; margin:0; height:32px; font-size:11px;">
                    <option value="todos" selected>TODAS AS ATIVIDADES</option>
                </select>
            </div>
            <div id="lista-pendentes-dados-aud"></div>`;

        const fTurma = document.getElementById('filtro-pendentes-turma-aud');
        const fTitulo = document.getElementById('filtro-pendentes-titulo-aud');

        const atualizarSelectAtividades = () => {
            const senha = fTurma.value;
            const filtradas = propostas.filter(p => {
                if (senha === "todos") return true;
                const turmaInfo = turmas.find(t => t.senha === senha);
                const semestreAlvo = turmaInfo ? turmaInfo.semestreOriginal : null;
                return (semestreAlvo && p.semestre && p.semestre.trim() === semestreAlvo.trim());
            });

            const titulosUnicos = [...new Set(filtradas.map(p => p.titulo))].sort();
            fTitulo.innerHTML = '<option value="todos" selected>TODAS AS ATIVIDADES</option>' + 
                titulosUnicos.map(t => `<option value="${t}">${t.toUpperCase()}</option>`).join('');
        };

        fTurma.onchange = () => {
            atualizarSelectAtividades();
            document.getElementById('lista-pendentes-dados-aud').innerHTML = '<p style="padding:40px; color:#64748b; text-align:center; font-weight:700;">SELECIONE UMA ATIVIDADE PARA VER QUEM AINDA NÃO ENVIOU.</p>';
        };

        fTitulo.onchange = () => {
            if (fTitulo.value === "todos") {
                document.getElementById('lista-pendentes-dados-aud').innerHTML = '<p style="padding:40px; color:#64748b; text-align:center; font-weight:700;">SELECIONE UMA ATIVIDADE ESPECÍFICA.</p>';
            } else {
                window.buscarAlunosQueFaltamAud(fTurma.value, fTitulo.value);
            }
        };

        atualizarSelectAtividades();
        document.getElementById('lista-pendentes-dados-aud').innerHTML = '<p style="padding:40px; color:#64748b; text-align:center; font-weight:700;">SELECIONE UMA TURMA PARA VER QUEM AINDA NÃO ENVIOU.</p>';
    };

    window.buscarAlunosQueFaltamAud = async (senhaTurma, tituloAtv) => {
        const listaDados = document.getElementById('lista-pendentes-dados-aud');
        if(!listaDados || tituloAtv === "todos") return;

        listaDados.innerHTML = `<div class="p4f-loader-wrapper"><div class="p4f-loader-ring"></div><p class="p4f-loader-text-modern">Buscando pendências...</p></div>`;

        try {
            const userAtual = window.authMethods.getAuth().currentUser;
            const qP = query(collection(db, "atividades_enviadas"), where("professorResponsavelId", "==", userAtual.uid), where("titulo", "==", tituloAtv), where("tipo", "==", "auditiva"));
            const snapP = await getDocs(qP);
            let dataPrazo = 'SEM PRAZO';
            let atvIdSet = new Set();

            snapP.forEach(docAtv => {
                atvIdSet.add(docAtv.id);
                if (docAtv.data().prazo) {
                    const partes = docAtv.data().prazo.split('-');
                    dataPrazo = `${partes[2]}/${partes[1]}/${partes[0]}`;
                }
            });
            window.prazoAtualPendentesAud = dataPrazo;

            let qAlunos;
            if (senhaTurma === "todos") {
                const qT = query(collection(db, "turmas"), where("professorResponsavelId", "==", userAtual.uid));
                const snapT = await getDocs(qT);
                const senhasTurmas = snapT.docs.map(d => d.data().senha);
                if (senhasTurmas.length === 0) return;
                qAlunos = query(collection(db, "usuarios"), where("turma", "in", senhasTurmas));
            } else {
                qAlunos = query(collection(db, "usuarios"), where("turma", "==", senhaTurma));
            }

            const snapAlunos = await getDocs(qAlunos);
            let alunosTurma = snapAlunos.docs.map(d => ({ uid: d.id, nome: d.data().nome }));

            const qEntregues = query(collection(db, "respostas_alunos"), where("tipo", "==", "auditiva"), where("titulo", "==", tituloAtv));
            const snapEntregues = await getDocs(qEntregues);
            const entregaramIds = new Set(snapEntregues.docs.map(d => d.data().alunoId));

            pendentesCache = alunosTurma.filter(aluno => !entregaramIds.has(aluno.uid));
            pendentesCache.sort((a, b) => (a.nome || "").localeCompare(b.nome || ""));
            
            window.paginaAtualPendentesAud = 1;
            window.renderizarListaPendentesAudPaginada();
        } catch (e) { 
            console.error(e);
            listaDados.innerHTML = '<p style="color:red; text-align:center; padding:20px;">Erro ao carregar lista.</p>'; 
        }
    };

    window.renderizarListaPendentesAudPaginada = () => {
        const containerDados = document.getElementById('lista-pendentes-dados-aud');
        if (!containerDados) return;

        if (pendentesCache.length === 0) {
            containerDados.innerHTML = '<p style="padding:40px; color:#10b981; text-align:center; font-weight:800;">TODA A TURMA JÁ FEZ! 🎉</p>';
            return;
        }

        const prazoLabel = window.prazoAtualPendentesAud || "---";
        const itensPorPagina = 8;
        const totalPaginas = Math.ceil(pendentesCache.length / itensPorPagina);
        const inicio = (window.paginaAtualPendentesAud - 1) * itensPorPagina;
        const listaFinal = pendentesCache.slice(inicio, inicio + itensPorPagina);

        let html = listaFinal.map(aluno => `
            <div class="card-premium-list" style="margin-bottom:10.5px; padding:0 15px; border-left:4px solid #ef4444; background:#fff; border-radius:8px; display:flex; align-items:center; box-shadow: 0 2px 4px rgba(0,0,0,0.05); height: 45px; box-sizing: border-box;">
                <div style="flex: 2; display: flex; align-items: center; gap: 10px; overflow: hidden;">
                    <i class="fa-solid fa-face-frown" style="color: #ef4444; font-size: 22px; flex-shrink: 0;"></i>
                    <h4 style="margin:0; color:#003058; font-size:12px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; font-weight: 800; text-transform: uppercase;">${aluno.nome || 'Sem Nome'}</h4>
                </div>
                <div style="flex: 1.5; display: flex; justify-content: flex-end; align-items: center; gap:12px;">
                    <span style="font-size: 9px; color: #94a3b8; font-weight: 800; text-transform: uppercase; white-space: nowrap;">PRAZO: ${prazoLabel}</span>
                    <span style="font-size:9px; padding:0 12px; background:#ef4444; color:white; border-radius:6px; font-weight:800; white-space:nowrap; height: 24px; display: flex; align-items: center;">NÃO FEZ AINDA</span>
                </div>
            </div>`).join('');

        if (totalPaginas > 1) {
            html += `<div style="display:flex; justify-content:center; align-items:center; gap:8px; margin-top:20px;">`;
            for (let i = 1; i <= totalPaginas; i++) {
                const ativa = i === window.paginaAtualPendentesAud;
                html += `<button onclick="window.paginaAtualPendentesAud=${i}; window.renderizarListaPendentesAudPaginada()" style="width: 40px; height: 40px; border-radius: 10px; border: 1px solid ${ativa ? '#003058' : '#e2e8f0'}; background: ${ativa ? '#003058' : 'white'}; color: ${ativa ? 'white' : '#64748b'}; font-weight: 700; cursor: pointer;">${i}</button>`;
            }
            html += `</div>`;
        }
        containerDados.innerHTML = html;
    };

    // --- CARREGAR SEMESTRES ---
    setTimeout(async () => {
        const div = document.getElementById('turma-pills-aud');
        const tInput = document.getElementById('titulo-aud');
        const pInput = document.getElementById('prazo-aud');
        const btnPub = document.querySelector('.btn-publish-aud');
        if (!div) return;

        // LIMPEZA FORÇADA DE TODOS OS CAMPOS (Executa sempre ao entrar/recarregar)
        if (!idEditandoAud) {
            if (tInput) { tInput.value = ""; tInput.readOnly = false; tInput.style.background = "#f8fafc"; }
            if (pInput) { pInput.value = ""; pInput.readOnly = false; pInput.style.background = "#f8fafc"; }
            if (btnPub) btnPub.innerText = "PUBLICAR ATIVIDADE AUDITIVA";

            for (let i = 1; i <= 10; i++) {
                const en = document.getElementById(`enunc-aud-${i}`);
                const a = document.getElementById(`opt-a-aud-${i}`);
                const b = document.getElementById(`opt-b-aud-${i}`);
                const c = document.getElementById(`opt-c-aud-${i}`);
                const cor = document.getElementById(`correct-aud-${i}`);
                
                if (en) { en.value = ""; en.readOnly = false; en.style.background = "#f8fafc"; }
                if (a) { a.value = ""; a.readOnly = false; a.style.background = "#f8fafc"; }
                if (b) { b.value = ""; b.readOnly = false; b.style.background = "#f8fafc"; }
                if (c) { c.value = ""; c.readOnly = false; c.style.background = "#f8fafc"; }
                if (cor) { cor.value = "A"; cor.style.pointerEvents = "auto"; cor.style.background = "#f8fafc"; }
                
                window.removerAudioQuestao(i);
                const btnUp = document.querySelector(`#content-aud-${i} .btn-icon-upload`);
                if (btnUp) btnUp.style.display = 'inline-flex';
            }
        }

        try {
            const auth = window.authMethods.getAuth();
            if (!auth.currentUser) return;

            const q = query(collection(db, "turmas"), where("professorResponsavelId", "==", auth.currentUser.uid));
            const snap = await getDocs(q);
            const mapaUnico = new Map();

            snap.forEach(d => {
                const data = d.data();
                if (data.semestre && data.senha) mapaUnico.set(data.semestre.trim(), data.senha);
            });

            const turmasLimpas = Array.from(mapaUnico, ([semestre, senha]) => ({ semestre, senha }));
            turmasLimpas.sort((a, b) => (parseInt(a.semestre.replace(/\D/g, '')) || 0) - (parseInt(b.semestre.replace(/\D/g, '')) || 0));

            div.innerHTML = '';
            const rawData = localStorage.getItem('p4f_import_auditiva');
            let dataImportada = null;
            if (rawData) {
                try { dataImportada = JSON.parse(rawData); } catch (e) { localStorage.removeItem('p4f_import_auditiva'); }
            }

            const origemBanco = dataImportada && dataImportada.origem === 'banco_atividades';

            turmasLimpas.forEach(t => {
                const btn = document.createElement('button');
                btn.className = 'btn-turma-pill';
                btn.innerText = t.semestre.toUpperCase();
                btn.dataset.nome = t.semestre;
                if (origemBanco) {
                    btn.style.pointerEvents = 'none';
                    if (t.semestre === dataImportada.semestre) btn.classList.add('active');
                    else btn.style.opacity = '0.3';
                } else {
                    btn.onclick = function () {
                        div.querySelectorAll('.btn-turma-pill').forEach(b => b.classList.remove('active'));
                        this.classList.add('active');
                    };
                }
                div.appendChild(btn);
            });

            if (!origemBanco && div.firstChild) div.firstChild.classList.add('active');

            // SE TIVER DADOS DO BANCO: PREENCHE, BLOQUEIA TUDO E LIBERA APENAS A DATA
            if (origemBanco) {
                if (tInput) { tInput.value = dataImportada.titulo; tInput.readOnly = true; tInput.style.background = "#f1f5f9"; }
                if (pInput) { pInput.value = ""; pInput.readOnly = false; pInput.style.background = "#fff"; pInput.focus(); }
                if (btnPub) btnPub.innerText = "PUBLICAR ATIVIDADE DO BANCO";

                dataImportada.questoes.forEach((q, idx) => {
                    const n = idx + 1;
                    const en = document.getElementById(`enunc-aud-${n}`);
                    const a = document.getElementById(`opt-a-aud-${n}`);
                    const b = document.getElementById(`opt-b-aud-${n}`);
                    const c = document.getElementById(`opt-c-aud-${n}`);
                    const cor = document.getElementById(`correct-aud-${n}`);
                    
                    if (en) { en.value = q.enunciado; en.readOnly = true; en.style.background = "#f1f5f9"; }
                    if (a) { a.value = q.opcoes.A; a.readOnly = true; a.style.background = "#f1f5f9"; }
                    if (b) { b.value = q.opcoes.B; b.readOnly = true; b.style.background = "#f1f5f9"; }
                    if (c) { c.value = q.opcoes.C; c.readOnly = true; c.style.background = "#f1f5f9"; }
                    if (cor) { cor.value = q.correta; cor.style.pointerEvents = "none"; cor.style.background = "#f1f5f9"; }

                    if (q.audioQuestao) {
                        const wrapper = document.getElementById(`audio-wrapper-aud-${n}`);
                        const src = document.getElementById(`audio-src-aud-${n}`);
                        const ply = document.getElementById(`audio-player-aud-${n}`);
                        if (src) src.src = q.audioQuestao;
                        if (ply) ply.load();
                        if (wrapper) { 
                            wrapper.style.display = 'block'; 
                            const btnRemover = wrapper.querySelector('button');
                            if (btnRemover) btnRemover.style.display = 'none';
                        }
                    }
                    const btnUp = document.querySelector(`#content-aud-${n} .btn-icon-upload`);
                    if (btnUp) btnUp.style.display = 'none';
                });
            }
    window.carregarAtividadesEnviadasAud();
            window.carregarRecebidasAud();
            window.carregarAlunosPendentesAud();
        } catch (e) { console.error(e); }
    }, 1500);

  window.handleAudioGeral = async (input) => {
        if (input.files && input.files[0]) {
            const modalUpload = document.getElementById('modal-upload-loading-aud');
            if (modalUpload) modalUpload.style.display = 'flex';
            try {
                const downloadURL = await window.uploadFile(input.files[0], 'audios_atividades');
                const player = document.getElementById('audio-geral-player-aud');
                const source = document.getElementById('audio-geral-src-aud');
                const wrapper = document.getElementById('audio-geral-wrapper-aud');
                if (source && player && wrapper) {
                    source.src = downloadURL;
                    player.load();
                    wrapper.style.display = 'flex';
                    window.triggerAutoSaveAud();
                }
            } catch (e) { console.error("Erro no upload do áudio geral:", e); }
            if (modalUpload) modalUpload.style.display = 'none';
        }
    };

    window.removerAudioGeral = () => {
        const wrapper = document.getElementById('audio-geral-wrapper-aud');
        const source = document.getElementById('audio-geral-src-aud');
        if (wrapper && source) {
            wrapper.style.display = 'none';
            source.src = "";
            window.triggerAutoSaveAud();
        }
    };

    window.processarImportacaoAud = () => {
        const campoTexto = document.getElementById('texto-importar-aud');
        if (!campoTexto) return;
        const texto = campoTexto.value.trim();
        if(!texto) return;
        const blocos = texto.split(/\n?\s*\d+[\)\.\-]\s*/).filter(b => b.trim().length > 5);
        blocos.forEach((bloco, i) => {
            if(i >= 10) return;
            const num = i + 1;
            const linhas = bloco.split('\n').map(l => l.trim()).filter(l => l !== "");
            if (linhas.length < 2) return;
            const enunciado = linhas[0].replace(/^[\d\.\)\s\-:]+/, "").trim();
            const optA = linhas.find(l => l.toLowerCase().startsWith('a)'))?.replace(/^[a-zA-Z]\)\s*/, '') || "";
            const optB = linhas.find(l => l.toLowerCase().startsWith('b)'))?.replace(/^[a-zA-Z]\)\s*/, '') || "";
            const optC = linhas.find(l => l.toLowerCase().startsWith('c)'))?.replace(/^[a-zA-Z]\)\s*/, '') || "";
            let correta = "A";
            const linhaGabarito = linhas.find(l => l.toLowerCase().includes('correct answer') || l.toLowerCase().includes('respuesta correcta'));
            if (linhaGabarito) {
                const matchLetra = linhaGabarito.match(/[:\-\s]+([abcABC])$/);
                if (matchLetra) correta = matchLetra[1].toUpperCase();
            }
            const elEnunc = document.getElementById(`enunc-aud-${num}`);
            const elA = document.getElementById(`opt-a-aud-${num}`);
            const elB = document.getElementById(`opt-b-aud-${num}`);
            const elC = document.getElementById(`opt-c-aud-${num}`);
            const elCorreta = document.getElementById(`correct-aud-${num}`);
            if(elEnunc) elEnunc.value = enunciado;
            if(elA) elA.value = optA;
            if(elB) elB.value = optB;
            if(elC) elC.value = optC;
            if(elCorreta) elCorreta.value = correta;
        });
        const modal = document.getElementById('modal-import-aud');
        if (modal) modal.style.display = 'none';
        campoTexto.value = "";
        localStorage.removeItem('p4f_import_auditiva');
        if(window.triggerAutoSaveAud) window.triggerAutoSaveAud();
        window.mostrarToastSucessoAud("Importação concluída!");
    };

    return `
    <style>
        .auditiva-container { width:100%; font-family:'Inter',sans-serif; padding:10px 15px; box-sizing:border-box; min-height: 100vh; }
        .card-aud { background:#fff; border-radius:12px; padding:18px; box-shadow:0 4px 12px rgba(0,0,0,0.05); border:1px solid #eef2f6; }
        .input-premium { width:100%; padding:9px; border:1px solid #e2e8f0; border-radius:8px; font-size:13px; background:#f8fafc; margin-bottom:10px; font-family:inherit; box-sizing:border-box; }
        .aud-btn-pill { min-width:32px; height:32px; border-radius:8px; border:1px solid #e2e8f0; background:#fff; cursor:pointer; font-weight:700; font-size:11px; color:#64748b; }
        .aud-btn-pill.active { background:#003058; color:#fff; border-color:#003058; }
        .btn-turma-pill { padding:6px 12px; border:1px solid #e2e8f0; background:#fff; border-radius:20px; cursor:pointer; font-size:11px; font-weight:700; margin-right:5px; white-space:nowrap; }
        .btn-turma-pill.active { background:#003058; color:#fff; }
        .main-tab-btn-aud { padding:7px 15px; border:none; background:none; cursor:pointer; font-weight:700; color:#64748b; }
        .main-tab-btn-aud.active { color:#003058; border-bottom:3px solid #003058; }
        .btn-publish-aud { background:#003058; color:#fff; border:none; padding:12px; width:100%; border-radius:10px; font-weight:700; cursor:pointer; margin-top:10px; display: flex; align-items: center; justify-content: center; gap: 10px; }
        .modal-aud { position:fixed; inset:0; background:rgba(0,48,88,0.4); backdrop-filter:blur(4px); display:none; justify-content:center; align-items:center; z-index:9999; padding:20px; }
        .modal-aud-content { background:#fff; width:100%; max-width:400px; border-radius:20px; padding:25px; text-align:center; }
        .btn-icon-upload { background:#f1f5f9; color:#003058; border:1px solid #e2e8f0; width:42px; height:42px; border-radius:10px; cursor:pointer; font-size:18px; display:flex; align-items:center; justify-content:center; }
    /* --- LOADING ULTRA MODERNO PLATAFOUR --- */
.p4f-loader-wrapper {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    min-height: 50vh;
    width: 100%;
    gap: 30px;
}
.p4f-loader-ring {
    width: 120px;
    height: 120px;
    border-radius: 50%;
    padding: 6px;
    background: conic-gradient(#003058 10%, #f1f5f9);
    -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
    -webkit-mask-composite: destination-out;
    mask-composite: exclude;
    animation: p4fSpinModern 1s linear infinite;
}
.p4f-loader-text-modern {
    color: #003058;
    font-size: 18px;
    font-weight: 800;
    letter-spacing: -1px;
    text-transform: uppercase;
    animation: p4fPulseText 1.8s ease-in-out infinite;
}
@keyframes p4fSpinModern { to { transform: rotate(360deg); } }
@keyframes p4fPulseText { 0%, 100% { opacity: 1; } 50% { opacity: 0.7; } }

.toast-sucesso {
    position: fixed;
    top: 20px;
    right: 20px;
    background: #003058;
    color: white;
    padding: 16px 24px;
    border-radius: 12px;
    box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.3);
    display: flex;
    align-items: center;
    gap: 12px;
    z-index: 10000;
    animation: slideIn 0.5s ease-out;
    font-weight: 600;
}

@keyframes slideIn {
    from { transform: translateX(100%); opacity: 0; }
    to { transform: translateX(0); opacity: 1; }
}
        </style>

    <div class="auditiva-container">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
            <h1 style="color:#003058; font-weight:800; margin:0; font-size:24px;">AUDITIVA</h1>
            <div id="save-status-aud" style="font-size:10px; color:#003058; font-weight:700;"></div>
        </div>

       <div class="main-tabs" style="display:flex; gap:10px; border-bottom:2px solid #e2e8f0; margin-bottom:15px;">
            <button id="tab-btn-aud-criar" class="main-tab-btn-aud active" onclick="window.switchMainTabAud('criar')">CRIAR</button>
            <button id="tab-btn-aud-enviadas" class="main-tab-btn-aud" onclick="window.switchMainTabAud('enviadas')">ENVIADAS</button>
            <button id="tab-btn-aud-recebidas" class="main-tab-btn-aud" onclick="window.switchMainTabAud('recebidas')">RECEBIDAS</button>
            <button id="tab-btn-aud-pendentes" class="main-tab-btn-aud" onclick="window.switchMainTabAud('pendentes')">PENDENTES</button>
        </div>

        <div id="pane-aud-criar" class="tab-pane-aud">
            <div class="card-aud">
                <label style="font-size:10px; font-weight:700; color:#94a3b8;">SEMESTRE:</label>
                <div id="turma-pills-aud" style="display:flex; overflow-x:auto; margin-bottom:10px; padding-bottom:5px;"></div>
                
                <div style="display:flex; flex-direction: column; gap: 8px; margin-top: 10px;">
    <div style="display:flex; gap: 8px; align-items: center;">
        <input type="text" id="titulo-aud" class="input-premium" placeholder="Título da Atividade" style="flex: 1; margin-bottom:0;" oninput="window.triggerAutoSaveAud()" autocomplete="off">

        <button onclick="document.getElementById('modal-import-aud').style.display='flex'" style="background:#10b981; color:#fff; border:none; padding:0 15px; height:38px; border-radius:8px; font-weight:700; cursor:pointer; font-size:11px;">IMPORTAR</button>

        <button onclick="document.getElementById('modal-script-aud').style.display='flex'" style="background:#8b5cf6; color:#fff; border:none; padding:0 15px; height:38px; border-radius:8px; font-weight:700; cursor:pointer; font-size:11px; display:flex; align-items:center; gap:5px;">
            <i class="fa-solid fa-file-lines"></i> SCRIPT
        </button>

        <button onclick="document.getElementById('file-aud-geral').click()" style="background:#f59e0b; color:#fff; border:none; padding:0 15px; height:38px; border-radius:8px; font-weight:700; cursor:pointer; font-size:11px; display:flex; align-items:center; gap:5px;" title="Um único áudio para todas as questões">
            <i class="fa-solid fa-headphones"></i> ÁUDIO
        </button>
        <input type="file" id="file-aud-geral" accept="audio/*" style="display:none" onchange="window.handleAudioGeral(this)">

        <input type="date" id="prazo-aud" class="input-premium" style="width:130px; margin-bottom:0;" onchange="window.triggerAutoSaveAud()" onfocus="this.min = new Date().toISOString().split('T')[0]" autocomplete="off">
    </div>

    <div id="modal-script-aud" class="modal-aud" style="display:none; position:fixed; inset:0; background:rgba(0,48,88,0.8); z-index:10000; align-items:center; justify-content:center;">
        <div class="modal-aud-content" style="max-width:600px; width:90%; background:white; padding:25px; border-radius:15px; text-align:center;">
            <h3 style="color:#003058; margin-top:0;">Script da Atividade</h3>
            <p style="font-size:12px; color:#64748b;">Cole aqui a transcrição dos áudios. Este texto ficará disponível para consulta do aluno após a realização da atividade.</p>
            <textarea id="script-texto-aud" class="input-premium" style="height:250px; resize:none; margin-top:10px;" placeholder="Ex: Speaker 1: Hello! How are you?..." oninput="window.triggerAutoSaveAud()" autocomplete="off"></textarea>
            <div style="display:flex; gap:10px; margin-top:15px;">
                <button class="btn-publish-aud" onclick="document.getElementById('modal-script-aud').style.display='none'" style="margin:0; flex:1; background:#8b5cf6;">SALVAR SCRIPT</button>
                <button class="btn-publish-aud" onclick="document.getElementById('modal-script-aud').style.display='none'" style="margin:0; flex:1; background:#f1f5f9; color:#64748b; border: 1px solid #e2e8f0;">FECHAR</button>
            </div>
        </div>
    </div>

    <div id="audio-geral-wrapper-aud" style="display:none; background:#fff9f2; padding:10px 15px; border-radius:12px; border:1px solid #f59e0b; align-items:center; gap:12px; margin-top:15px; margin-bottom:15px; box-shadow: 0 2px 6px rgba(245,158,11,0.1);">
        <div style="background:#f59e0b; color:white; width:32px; height:32px; border-radius:8px; display:flex; align-items:center; justify-content:center;">
            <i class="fa-solid fa-headphones"></i>
        </div>
        <div style="flex:1;">
            <label style="display:block; font-size:9px; font-weight:800; color:#b45309; text-transform:uppercase; margin-bottom:4px;">Áudio Geral da Atividade</label>
            <audio id="audio-geral-player-aud" controls style="width:100%; height:30px;"><source id="audio-geral-src-aud" src=""></audio>
        </div>
        <button onclick="window.removerAudioGeral()" style="border:none; background:#fee2e2; color:#ef4444; width:32px; height:32px; border-radius:8px; cursor:pointer; display:flex; align-items:center; justify-content:center; transition:0.2s;" title="Remover Áudio Geral">
            <i class="fa-solid fa-trash-can"></i>
        </button>
    </div>
</div>

<div id="modal-import-aud" class="modal-aud" style="display:none; position:fixed; inset:0; background:rgba(0,48,88,0.8); z-index:10000; align-items:center; justify-content:center;">
    <div class="modal-aud-content" style="max-width:600px; width:90%; background:white; padding:25px; border-radius:15px; text-align:center;">
        <h3 style="color:#003058; margin-top:0;">Importar Atividade Auditiva</h3>
        <p style="font-size:12px; color:#64748b;">Cole o texto da IA (questões, alternativas e gabarito).<br>Os áudios devem ser enviados manualmente em cada questão após a importação.</p>
        <textarea id="texto-importar-aud" class="input-premium" style="height:250px; resize:none; margin-top:10px;" placeholder="Cole o texto aqui..."></textarea>
        <div style="display:flex; gap:10px; margin-top:15px;">
            <button class="btn-publish-aud" onclick="window.processarImportacaoAud()" style="margin:0; flex:1;">PROCESSAR AGORA</button>
            <button class="btn-publish-aud" onclick="document.getElementById('modal-import-aud').style.display='none'" style="margin:0; flex:1; background:#f1f5f9; color:#64748b; border: 1px solid #e2e8f0;">CANCELAR</button>
        </div>
    </div>
</div>
                <div style="display:flex; gap:5px; overflow-x:auto; padding-bottom:5px; margin-bottom:10px; margin-top: 15px;">
                    ${[1,2,3,4,5,6,7,8,9,10].map(n=>`<button id="btn-aud-${n}" class="aud-btn-pill ${n===1?'active':''}" onclick="window.switchQuestaoAud(${n})">${n}</button>`).join('')}
                </div>

                <div id="questoes-aud-container" style="background:#fbfcfd; padding:15px; border-radius:12px; border:1px solid #f1f5f9; min-height:180px;">
                    ${[1,2,3,4,5,6,7,8,9,10].map(n=>`
                        <div id="content-aud-${n}" class="aud-content-box" style="display:${n===1?'block':'none'};">
                            <textarea id="enunc-aud-${n}" class="input-premium" placeholder="Pergunta ${n} sobre o áudio..." oninput="window.triggerAutoSaveAud()" autocomplete="off"></textarea>
                            <div style="display:grid; grid-template-columns: repeat(3, 1fr); gap:8px;">
                                <input type="text" id="opt-a-aud-${n}" class="input-premium" placeholder="A" oninput="window.triggerAutoSaveAud()" autocomplete="off">
<input type="text" id="opt-b-aud-${n}" class="input-premium" placeholder="B" oninput="window.triggerAutoSaveAud()" autocomplete="off">
<input type="text" id="opt-c-aud-${n}" class="input-premium" placeholder="C" oninput="window.triggerAutoSaveAud()" autocomplete="off">
                            </div>
                            <div style="display:flex; flex-direction:column; gap:15px; margin-top:15px;">
                                <div style="display:flex; align-items:center; gap:10px;">
                                    <label style="font-size:10px; font-weight:700; color:#94a3b8;">CORRETA:</label>
                                    <select id="correct-aud-${n}" class="input-premium" style="width:60px; margin:0;" onchange="window.triggerAutoSaveAud()">
                                        <option value="A">A</option>
                                        <option value="B">B</option>
                                        <option value="C">C</option>
                                    </select>
                                </div>
                                
                                <div style="display:flex; flex-direction:column; gap:5px; width:100%; padding-top:10px; border-top: 1px dashed #e2e8f0;">
                                    <div id="audio-wrapper-aud-${n}" style="display:none; background:#f8fafc; padding:8px; border-radius:8px; border:1px solid #e2e8f0; margin-bottom:5px;">
                                        <audio id="audio-player-aud-${n}" controls style="width:100%; height:30px;"><source id="audio-src-aud-${n}" src=""></audio>
                                        <button onclick="window.removerAudioQuestao(${n})" style="border:none; background:none; color:#ef4444; font-size:10px; cursor:pointer; font-weight:700;">REMOVER ÁUDIO DA QUESTÃO</button>
                                    </div>
                                    <button class="btn-icon-upload" onclick="document.getElementById('file-aud-q-${n}').click()" title="Anexar Áudio nesta Questão" style="width:100%; height:36px; font-size:13px;">
                                        <i class="fa-solid fa-microphone-lines" style="margin-right:8px;"></i> ADICIONAR ÁUDIO À QUESTÃO ${n}
                                    </button>
                                    <input type="file" id="file-aud-q-${n}" accept="audio/*" style="display:none" onchange="window.handleAudioQuestao(this, ${n})" autocomplete="off">
                                </div>
                            </div>
                        </div>
                    `).join('')}
                </div>
                <button class="btn-publish-aud" onclick="window.enviarAtividadeAuditiva(false)">PUBLICAR ATIVIDADE AUDITIVA</button>
            </div>
        </div>

        <div id="pane-aud-enviadas" class="tab-pane-aud" style="display:none;"><div id="lista-enviadas-aud"></div></div>
        <div id="pane-aud-recebidas" class="tab-pane-aud" style="display:none;"><div id="lista-recebidas-aud"></div></div>
        <div id="pane-aud-pendentes" class="tab-pane-aud" style="display:none;"><div id="lista-pendentes-aud-content"></div></div>

        <div id="modal-upload-loading-aud" class="modal-aud">
            <div class="modal-aud-content" style="width: auto; padding: 40px;">
                <i class="fa-solid fa-circle-notch fa-spin" style="font-size: 40px; color: #003058; margin-bottom: 20px;"></i>
                <h3 style="margin: 0; color: #003058;">Fazendo upload...</h3>
                <p style="color: #64748b; font-size: 14px; margin-top: 10px;">Aguarde a conclusão do processamento.</p>
            </div>
        </div>
        <div id="modal-alert-aud" class="modal-aud">
    <div class="modal-aud-content">
        <div id="alert-icon-aud" style="margin-bottom:10px;"></div>
        <h3 id="alert-title-aud"></h3>
        <p id="alert-msg-aud"></p>
        <button class="btn-publish-aud" onclick="window.closeAlertAud()">OK</button>
    </div>
</div>

<div id="modal-view-details-aud" class="modal-aud">
    <div class="modal-aud-content" style="max-width: 600px; padding: 0; overflow: hidden; border-radius: 16px;">
        <div style="background: #003058; color: white; padding: 20px; display: flex; justify-content: space-between; align-items: center;">
            <h3 id="view-title-aud" style="margin: 0; font-size: 18px;">Visualizar Atividade</h3>
            <button onclick="window.closeViewDetailsAud()" style="background: rgba(255,255,255,0.1); border: none; color: white; cursor: pointer; width: 30px; height: 30px; border-radius: 50%;"><i class="fa-solid fa-xmark"></i></button>
        </div>
        <div id="view-body-aud" style="padding: 20px; max-height: 70vh; overflow-y: auto; background: #f8fafc; text-align: left;">
            </div>
        <div style="padding: 15px; border-top: 1px solid #e2e8f0; background: white;">
            <button class="btn-publish-aud" style="margin: 0;" onclick="window.closeViewDetailsAud()">FECHAR VISUALIZAÇÃO</button>
        </div>
    </div>
</div>
        <div id="modal-confirm-aud" class="modal-aud"><div class="modal-aud-content"><h3 id="confirm-title-aud">Confirmar?</h3><p id="confirm-msg-aud"></p><div style="display:flex; gap:10px;"><button class="btn-publish-aud" style="background:#ef4444" onclick="window.pendingConfirmActionAud()">SIM</button><button class="btn-publish-aud" style="background:#f1f5f9; color:#64748b" onclick="document.getElementById('modal-confirm-aud').style.display='none'">NÃO</button></div></div></div>
    </div>`;
});