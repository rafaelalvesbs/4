window.Router.register('homealunoclm', async () => {
    const db = window.db;
    const { doc, getDoc, collection, query, where, onSnapshot, getDocs } = window.fsMethods;
    const azulPadrao = "#003058";
    const verdeAlerta = "#22c55e";

    // GARANTIR VARIÁVEIS NO WINDOW
    if (typeof window.countEscrita === 'undefined') window.countEscrita = null;
    if (typeof window.countOral === 'undefined') window.countOral = null;
    if (typeof window.countGramatica === 'undefined') window.countGramatica = null;
    if (typeof window.countAuditiva === 'undefined') window.countAuditiva = null;
    if (typeof window.avisoCount === 'undefined') window.avisoCount = null;
    if (typeof window.msgCount === 'undefined') window.msgCount = null;
    if (typeof window.feedbackCount === 'undefined') window.feedbackCount = null;
    if (typeof window.materialCount === 'undefined') window.materialCount = null;
    
    const carregarDadosHomeAluno = async () => {
        try {
            const auth = window.authMethods.getAuth();
            const user = auth.currentUser;
            if (!user) return;

            const userDoc = await getDoc(doc(db, "usuarios", user.uid));
            if (!userDoc.exists()) return;
            
            const dadosUsuario = userDoc.data();
            
            // CORREÇÃO: Pega o vínculo correto (turma ou codigoAcesso)
            const turmaAluno = (dadosUsuario.turma || dadosUsuario.codigoAcesso || "").toString().trim();
            
            let semestreAluno = "";
            if (turmaAluno) {
                const qTurma = query(collection(db, "turmas"), where("senha", "==", turmaAluno));
                const snapTurma = await getDocs(qTurma);
                semestreAluno = !snapTurma.empty ? snapTurma.docs[0].data().semestre : "";
            }

            const nomes = (dadosUsuario.nome || "").split(" ");
            const nomeExibicao = nomes.slice(0, 2).join(" ");
            
            const elBoasVindas = document.getElementById('boas-vindas-aluno');
            if (elBoasVindas) {
                elBoasVindas.innerHTML = `OLÁ,<br>${nomeExibicao}!`;
            }

            const verificarAlertaPersistent = (cardId, totalAtual) => {
                const storageKey = `visto_${cardId}_${user.uid}`;
                const ultimoVisto = parseInt(localStorage.getItem(storageKey) || "0");
                const cardEl = document.getElementById(cardId);
                if (cardEl) {
                    if (totalAtual > ultimoVisto) cardEl.classList.add('blink-alerta');
                    else cardEl.classList.remove('blink-alerta');
                }
            };

            // --- MONITORAMENTO DE ATIVIDADES PENDENTES ---
            const monitorarAtividadesSync = (tipo, elId, cardId, globalVar) => {
                const qResp = query(collection(db, "respostas_alunos"), where("alunoId", "==", user.uid), where("tipo", "==", tipo));

                onSnapshot(qResp, (snapResp) => {
                    const respondidasIds = snapResp.docs.map(d => {
                        const data = d.data();
                        return data.atividadeId || data.idAtividade || data.propostaId || data.id;
                    });

                    const qAtv = query(collection(db, "atividades_enviadas"), where("tipo", "==", tipo));
                    
                    onSnapshot(qAtv, (snapAtv) => {
                        let pendentes = 0;
                        snapAtv.docs.forEach(docAtv => {
                            const atv = docAtv.data();
                            const idAtv = docAtv.id;
                            
                            const tRaiz = (atv.turma || "").toString().trim();
                            const sRaiz = (atv.semestre || "").toString().trim();
                            const tArray = Array.isArray(atv.turmasSelecionadas) ? atv.turmasSelecionadas : [];

                            const pertenceAoAluno = 
                                (turmaAluno !== "" && (tRaiz === turmaAluno || tArray.includes(turmaAluno))) ||
                                (semestreAluno !== "" && (tRaiz === semestreAluno || sRaiz === semestreAluno));

                            if (pertenceAoAluno && !respondidasIds.includes(idAtv)) {
                                pendentes++;
                            }
                        });

                        const el = document.getElementById(elId);
                        if (el) el.innerText = pendentes;

                        const card = document.getElementById(cardId);
                        const storageKey = `visto_${cardId}_${user.uid}`;
                        const ultimoVisto = parseInt(localStorage.getItem(storageKey) || "0");

                        if (card) {
                            if (pendentes > 0 && pendentes > ultimoVisto) {
                                card.classList.add('blink-alerta');
                            } else {
                                card.classList.remove('blink-alerta');
                            }
                        }
                        window[globalVar] = pendentes;
                    });
                });
            };

            monitorarAtividadesSync("escrita", "count-escrita", "card-escrita", "countEscrita");
            monitorarAtividadesSync("oral", "count-oral", "card-oral", "countOral");
            monitorarAtividadesSync("gramatica", "count-gramatica", "card-gramatica", "countGramatica");
            monitorarAtividadesSync("auditiva", "count-auditiva", "card-auditiva", "countAuditiva");

            // --- MONITORAMENTO DE MATERIAIS (LÓGICA SYNC POR SEMESTRE/PROFESSOR) ---
            const monitorarMateriaisHome = async () => {
                try {
                    // Busca ID do professor via turma para filtrar materiais
                    const qTurmaMat = query(collection(db, "turmas"), where("senha", "==", turmaAluno));
                    const snapTurmaMat = await getDocs(qTurmaMat);
                    if (snapTurmaMat.empty) return;

                    const profId = snapTurmaMat.docs[0].data().professorResponsavelId;
                    const semestreLimpo = semestreAluno.trim().toUpperCase();
                    const buscaChaveMaterial = `${profId}_${semestreLimpo}`;

                    const qMat = query(collection(db, "materialdeapoioprofessorclm"), where("buscaChave", "==", buscaChaveMaterial));
                    
                    onSnapshot(qMat, (snap) => {
                        const total = snap.size;
                        const el = document.getElementById('card-material-count');
                        if (el) el.innerText = total;

                        const card = document.getElementById('card-material');
                        if (card) {
                            const storageKey = `visto_card-material_${user.uid}`;
                            const ultimoVisto = parseInt(localStorage.getItem(storageKey) || "0");
                            
                            if (total > ultimoVisto) {
                                card.classList.add('blink-alerta');
                            } else {
                                card.classList.remove('blink-alerta');
                            }
                        }
                        window.materialCount = total;
                    });
                } catch (errMat) {
                    console.error("Erro ao sincronizar contagem de materiais:", errMat);
                }
            };
            monitorarMateriaisHome();

            const monitorarFeedbacksHome = () => {
                const qRed = query(collection(db, "redacoes"), where("alunoId", "==", user.uid));
                const qResp = query(collection(db, "respostas_alunos"), where("alunoId", "==", user.uid));
                const qForum = query(collection(db, "forum_comentarios"), where("citacao.nome", "==", nomeExibicao));
                
                let cRed = 0;
                let cResp = 0;
                let cForum = 0;

                const atualizarCardFeedback = () => {
                    const total = cRed + cResp + cForum;
                    const elFeedback = document.getElementById('card-feedback-count');
                    if (elFeedback) elFeedback.innerText = total;

                    if (window.feedbackCount !== null && total > window.feedbackCount) {
                        const card = document.getElementById('card-feedback');
                        if (card) {
                            card.classList.remove('blink-alerta');
                            void card.offsetWidth;
                            card.classList.add('blink-alerta');
                        }
                    }
                    window.feedbackCount = total;
                    verificarAlertaPersistent('card-feedback', total);
                };

                onSnapshot(qRed, (snap) => {
                    cRed = snap.docs.filter(d => {
                        const data = d.data();
                        return data.status === 'corrigida' || data.feedbackProfessor;
                    }).length;
                    atualizarCardFeedback();
                });

                onSnapshot(qResp, (snap) => {
                    cResp = snap.docs.filter(d => {
                        const data = d.data();
                        const corrigido = (data.tipo === 'escrita' && (data.status === 'corrigida' || data.feedbackProfessor)) || (data.tipo === 'oral' && data.avaliated === true) || data.avaliado === true;
                        return corrigido;
                    }).length;
                    atualizarCardFeedback();
                });

                onSnapshot(qForum, (snap) => {
                    cForum = snap.docs.filter(d => d.data().autorId !== user.uid).length;
                    atualizarCardFeedback();
                });
            };
            monitorarFeedbacksHome();

            onSnapshot(query(collection(db, "mensagens_diretas"), where("destinatarioId", "==", user.uid)), (snap) => {
                const total = snap.size;
                const el = document.getElementById('card-msg-count');
                if (el) el.innerText = total;
                window.msgCount = total;
                verificarAlertaPersistent('card-msg', total);
            });

            const monitorarForumHome = () => {
                const qForum = query(collection(db, "forum_topicos"));
                onSnapshot(qForum, (snap) => {
                    const topicosVisiveis = snap.docs.filter(docSnap => {
                        const t = docSnap.data();
                        const destinoID = String(t.destinoID || "").trim();
                        const minhaTurma = turmaAluno; 
                        const meuSemestre = semestreAluno; 

                        if (t.destinoTipo === 'turma') return destinoID === minhaTurma;
                        if (t.destinoTipo === 'semestre') return destinoID === meuSemestre;
                        return false;
                    }).length;

                    const el = document.getElementById('card-forum-count');
                    if (el) el.innerText = topicosVisiveis;
                    verificarAlertaPersistent('card-forum', topicosVisiveis);
                });
            };
            monitorarForumHome();

            const monitorarProximoEventoAluno = async () => {
                const elTitulo = document.getElementById('prox-evento-titulo');
                const elData = document.getElementById('prox-evento-data');
                if (!elTitulo || !turmaAluno) return;

                try {
                    const qTurma = query(collection(db, "turmas"), where("senha", "==", turmaAluno));
                    const snapTurma = await getDocs(qTurma);
                    if (snapTurma.empty) return;
                    const professorId = snapTurma.docs[0].data().professorResponsavelId;

                    const qEventos = query(collection(db, "eventos"), where("professorResponsavelId", "==", professorId));
                    onSnapshot(qEventos, (snapEv) => {
                        const hoje = new Date().setHours(0, 0, 0, 0);
                        const eventos = snapEv.docs
                            .map(d => d.data())
                            .filter(e => new Date(e.data + 'T00:00:00') >= hoje)
                            .sort((a, b) => a.data.localeCompare(b.data));

                        if (eventos.length > 0) {
                            const prox = eventos[0];
                            const [ano, mes, dia] = prox.data.split('-');
                            elTitulo.innerText = prox.titulo;
                            elData.innerText = `${dia}/${mes}/${ano}`;
                        } else {
                            elTitulo.innerText = "Nenhum";
                            elData.innerText = "--/--/--";
                        }
                    });
                } catch (err) {
                    console.error("Erro ao monitorar evento no home:", err);
                }
            };
            monitorarProximoEventoAluno();
            // ADICIONE A LINHA ABAIXO EXATAMENTE AQUI:
            monitorarEscutometroHomeAluno(db, user);

        } catch (e) { 
            console.error("Erro na Home Aluno:", e); 
            const elBoasVindas = document.getElementById('boas-vindas-aluno');
            if (elBoasVindas) elBoasVindas.innerText = "ERRO AO CARREGAR";
        }
    };

    window.acaoAtividadeTipo = (cardId, tipo) => {
        const total = document.getElementById(`count-${tipo}`)?.innerText || "0";
        const user = window.authMethods.getAuth().currentUser;
        localStorage.setItem(`visto_${cardId}_${user.uid}`, total);
        document.getElementById(cardId)?.classList.remove('blink-alerta');
        window.location.hash = (tipo === 'gramatica' || tipo === 'auditiva' || tipo === 'oral') ? `#${tipo}alunoclm` : `#atividadesclm?tipo=${tipo}`;
    };

    window.acaoEscrita = () => {
        const total = document.getElementById('count-escrita')?.innerText || "0";
        const user = window.authMethods.getAuth().currentUser;
        localStorage.setItem(`visto_card-escrita_${user.uid}`, total);
        document.getElementById('card-escrita')?.classList.remove('blink-alerta');
        window.location.hash = '#escritaalunoclm';
    };

    window.acaoMaterial = () => {
        const total = document.getElementById('card-material-count')?.innerText || "0";
        const user = window.authMethods.getAuth().currentUser;
        localStorage.setItem(`visto_card-material_${user.uid}`, total);
        document.getElementById('card-material')?.classList.remove('blink-alerta');
        window.location.hash = '#materialalunoclm';
    };

    window.acaoFeedbacks = () => {
        const total = document.getElementById('card-feedback-count')?.innerText || "0";
        const user = window.authMethods.getAuth().currentUser;
        localStorage.setItem(`visto_card-feedback_${user.uid}`, total);
        document.getElementById('card-feedback')?.classList.remove('blink-alerta');
        window.location.hash = '#feedbackdoalunoclm';
    };

    window.acaoForum = () => {
        const total = document.getElementById('card-forum-count')?.innerText || "0";
        const user = window.authMethods.getAuth().currentUser;
        if (user) localStorage.setItem(`visto_card-forum_${user.uid}`, total);
        document.getElementById('card-forum')?.classList.remove('blink-alerta');
        window.location.hash = '#forumalunoclm';
    };

    setTimeout(carregarDadosHomeAluno, 200);

    return `
        <style>
            .header-prof { width: 100%; margin-bottom: 25px; }
            .stats-grid { 
                display: grid; 
                grid-template-columns: repeat(4, 1fr); 
                gap: 20px; 
                margin-bottom: 20px; 
            }
            .stat-card { 
                background: #fff; 
                padding: 20px; 
                border-radius: 18px; 
                box-shadow: 0 4px 20px rgba(0,0,0,0.05); 
                display: flex; 
                flex-direction: column; 
                height: 140px; 
                width: 100%;
                box-sizing: border-box; 
                border-top: 6px solid ${azulPadrao}; 
                transition: 0.3s; 
                position: relative;
                overflow: hidden;
            }
            .stat-card.clickable { cursor: pointer; }
            .stat-card.clickable:hover { transform: translateY(-3px); box-shadow: 0 6px 20px rgba(0,0,0,0.1); }
            
            .stat-card span { font-size: 0.7rem; color: #64748b; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; }
            .stat-card .count { font-size: 1.8rem; color: ${azulPadrao}; margin-top: 5px; font-weight: 800; }
            .stat-card .event-title { font-size: 1.1rem; color: ${azulPadrao}; font-weight: 800; line-height: 1.2; margin-bottom: 5px; }
            .stat-card .event-date { font-size: 0.85rem; color: #004b87; font-weight: 600; margin-top: 5px; }

            .blink-alerta { animation: pulse-verde-aluno 1s infinite !important; border-top-color: ${verdeAlerta} !important; box-shadow: 0 0 15px rgba(34, 197, 94, 0.4) !important; }
            @keyframes pulse-verde-aluno { 0% { background-color: #ffffff; } 50% { background-color: #f0fdf4; } 100% { background-color: #ffffff; } }

            @media (max-width: 1024px) { 
                .stats-grid { grid-template-columns: repeat(2, 1fr); gap: 12px; } 
            }

            @media (max-width: 600px) { 
                .stats-grid { 
                    grid-template-columns: repeat(2, 1fr) !important; 
                    gap: 10px; 
                }
                .stat-card { 
                    padding: 15px;
                    height: 110px;
                    border-radius: 15px;
                    justify-content: flex-start;
                    border: none !important;
                    border-top: 6px solid ${azulPadrao} !important;
                }
                .stat-card span { font-size: 0.55rem; letter-spacing: 0; }
                .stat-card .count { font-size: 1.5rem; margin-top: 2px; }
                .stat-card .event-title { font-size: 0.75rem; }
                .stat-card .event-date { font-size: 0.65rem; }
                
                .blink-alerta { border-top: 6px solid ${verdeAlerta} !important; }
            }
        </style>

        <div class="header-prof">
            <h1 id="boas-vindas-aluno" style="text-transform: uppercase; font-weight: 800; color: ${azulPadrao}; margin:0; line-height: 1.1;">CARREGANDO...</h1>
            <p id="subtitulo-aluno" style="color: #64748b; font-weight: 500; font-size: 1.1rem; margin: 5px 0;">Bons estudos hoje!</p>
        </div>

        <hr style="border:0; border-top:2px solid #f1f5f9; margin: 20px 0 30px 0;">

        <div class="stats-grid">
            <div class="stat-card clickable" id="card-escrita" onclick="window.acaoEscrita()">
                <span>Escritas recebidas</span>
                <div id="count-escrita" class="count">0</div>
            </div>
            <div class="stat-card clickable" id="card-oral" onclick="window.acaoAtividadeTipo('card-oral', 'oral')">
                <span>Orais recebidas</span>
                <div id="count-oral" class="count">0</div>
            </div>
            <div class="stat-card clickable" id="card-gramatica" onclick="window.acaoAtividadeTipo('card-gramatica', 'gramatica')">
                <span>Gramáticas recebidas</span>
                <div id="count-gramatica" class="count">0</div>
            </div>
            <div class="stat-card clickable" id="card-auditiva" onclick="window.acaoAtividadeTipo('card-auditiva', 'auditiva')">
                <span>Auditivas recebidas</span>
                <div id="count-auditiva" class="count">0</div>
            </div>
            <div class="stat-card clickable" id="card-eventos" onclick="window.location.hash = '#calendarioclm'">
                <span>Próximo Evento</span>
                <div id="prox-evento-titulo" class="event-title">Nenhum</div>
                <div id="prox-evento-data" class="event-date">--/--/--</div>
            </div>
            <div class="stat-card clickable" id="card-feedback" onclick="window.acaoFeedbacks()">
                <span>Feedbacks Recebidos</span>
                <div id="card-feedback-count" class="count">0</div>
            </div>
            <div class="stat-card clickable" id="card-forum" onclick="window.acaoForum()">
                <span>Dúvidas</span>
                <div id="card-forum-count" class="count">0</div>
            </div>
           <div class="stat-card clickable" id="card-material" onclick="window.acaoMaterial()">
                <span>Material</span>
                <div id="card-material-count" class="count">0</div>
            </div>
            <div class="stat-card clickable" id="card-escutometro-aluno" onclick="window.location.hash='#escutometroclm'">
                <span>Escutômetro</span>
                <div id="tempo-escutometro-home-aluno" class="count" style="font-size: 1.5rem;">00:00:00</div>
            </div>
        </div>
    `;
});

const monitorarEscutometroHomeAluno = async (db, user) => {
    const elDisplay = document.getElementById('tempo-escutometro-home-aluno');
    if (!elDisplay) return;

    const { collection, getDocs, query, where, onSnapshot } = window.fsMethods;

    const atualizarSomaSemanal = async () => {
        console.log("--- INICIANDO SOMA ESCUTÔMETRO HOME ---");
        
        const hoje = new Date();
        const dom = new Date(hoje);
        dom.setDate(hoje.getDate() - hoje.getDay());
        dom.setHours(0, 0, 0, 0);
        const limiteI = dom.getTime();

        const sab = new Date(dom);
        sab.setDate(dom.getDate() + 6);
        sab.setHours(23, 59, 59, 999);
        const limiteF = sab.getTime();

        try {
            let totalSegundos = 0;

            // 1. Soma métricas avulsas (Logs)
            const qEsc = query(collection(db, "metricas_estudo"), where("alunoId", "==", user.uid));
            const snapEsc = await getDocs(qEsc);
            snapEsc.forEach(d => {
                const docData = d.data();
                if (docData.dataInicioSemana >= limiteI && docData.dataInicioSemana <= limiteF) {
                    totalSegundos += (docData.segundosOuvidos || 0);
                }
            });
            console.log("Soma Logs:", totalSegundos);

            // 2. Soma atividades auditivas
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
                        totalSegundos += (partes[0] || 0) + ((partes[1] || 0) * 60) + ((partes[2] || 0) * 3600);
                    }
                }
            });
            console.log("Soma Total (Logs + Atividades):", totalSegundos);

            // Renderizar
            const h = Math.floor(totalSegundos / 3600);
            const m = Math.floor((totalSegundos % 3600) / 60);
            const s = totalSegundos % 60;
            elDisplay.innerText = `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;

        } catch (e) {
            console.error("Erro no Escutômetro Home:", e);
        }
    };

    // Executa a primeira vez
    atualizarSomaSemanal();

    // Fica ouvindo mudanças na coleção para atualizar o card automaticamente se o aluno ouvir algo
    const qUpdate = query(collection(db, "metricas_estudo"), where("alunoId", "==", user.uid));
    onSnapshot(qUpdate, () => {
        console.log("Mudança detectada no Escutômetro, recalculando...");
        atualizarSomaSemanal();
    });
};