window.Router.register('auditivaalunoclm', async () => {
    const db = window.db;
    const { 
        collection, getDocs, addDoc, doc, query, where, serverTimestamp, getDoc 
    } = window.fsMethods;
    const auth = window.authMethods.getAuth();

    let atividadeAtual = null;
    let respostasAlun = {};
    let cachePendentes = [];
    let atividadesEnviadasCache = [];
    let dadosTurmaAluno = null;
    let paginaAtualRecebidas = 1;
    let paginaAtualEnviadas = 1;
    let modoVisualizacao = false;
    const itensPorPaginaRecebidas = window.innerWidth <= 768 ? 4 : 9;
    const itensPorPaginaEnviadas = window.innerWidth <= 768 ? 3 : 9;

    // Variáveis do Escutômetro com Persistência e Sincronização
    let tempoAudioAcumulado = 0;
    let acumuladorParaGlobal = 0; // Variável fundamental para o Firebase
    let ultimoTimeUpdate = 0;
    let estaOuvindo = false;

    // Função para salvar progresso do áudio localmente
    const salvarProgressoAudioLocal = () => {
        if (atividadeAtual && atividadeAtual.id) {
            localStorage.setItem(`escutometro_${atividadeAtual.id}`, tempoAudioAcumulado);
        }
    };

    // Função para recuperar progresso do áudio
    const recuperarProgressoAudioLocal = (id) => {
        const salvo = localStorage.getItem(`escutometro_${id}`);
        return salvo ? parseFloat(salvo) : 0;
    };

    window.revisarAtividadeAud = (idAtv) => {
        const atvEnviada = atividadesEnviadasCache.find(a => a.atividadeId === idAtv);
        if (!atvEnviada) return;

        const original = cachePendentes.find(p => p.id === idAtv);

        atividadeAtual = { 
            id: atvEnviada.atividadeId, 
            titulo: atvEnviada.titulo, 
            questoes: atvEnviada.questoesOriginais || (original ? original.questoes : []),
            audioGeral: atvEnviada.audioGeral || (original ? original.audioGeral : ""),
            audioQuestao: atvEnviada.audioQuestao || (original ? original.audioQuestao : ""),
            scriptAudio: atvEnviada.scriptAudio || (original ? original.scriptAudio : "")
        };

        respostasAlun = atvEnviada.respostas;
        modoVisualizacao = true;
        indiceQuestaoAtiva = 0;

        document.getElementById('tela-listagem').style.display = 'none';
        document.getElementById('tela-execucao').style.display = 'block';
        document.getElementById('atv-titulo-exec').innerText = atividadeAtual.titulo;
        
        // Configura Revisão: Esconde cronômetros e reseta flags de contagem
        const boxCron = document.querySelector('.cronometro-box');
        const boxAudio = document.querySelector('.escutometro-box');

        if(boxCron) boxCron.style.display = 'none';
        if(boxAudio) boxAudio.style.display = 'none';

        estaOuvindo = false;
        acumuladorParaGlobal = 0;
        
        // Exibe ou oculta o botão de script baseado na existência do texto
        const btnScript = document.getElementById('btn-ver-script-aud');
        if (btnScript) {
            btnScript.style.display = atividadeAtual.scriptAudio ? 'flex' : 'none';
        }

        window.renderizarQuestaoAtualAud();
    };

    window.abrirModalScriptAud = () => {
        const modal = document.getElementById('modal-script-aluno-aud');
        const corpo = document.getElementById('script-corpo-texto');
        if (!modal || !corpo) return;

        corpo.innerText = atividadeAtual.scriptAudio || "O professor não disponibilizou o script para esta atividade.";
        modal.style.display = 'flex';
    };

    window.fecharModalScriptAud = () => {
        const modal = document.getElementById('modal-script-aluno-aud');
        if (modal) modal.style.display = 'none';
    };
    
    let indiceQuestaoAtiva = 0;

    // Variáveis do Cronômetro
    let tempoInicio = null;
    let intervaloCronometro = null;

    const buscarDadosContexto = async () => {
        const userRef = auth.currentUser;
        if (!userRef) return;
        try {
            const alunoDoc = await getDoc(doc(db, "usuarios", userRef.uid));
            if (alunoDoc.exists()) {
                const dadosUser = alunoDoc.data();
                const qTurma = query(collection(db, "turmas"), where("senha", "==", dadosUser.turma));
                const snapTurma = await getDocs(qTurma);
                if (!snapTurma.empty) {
                    dadosTurmaAluno = snapTurma.docs[0].data();
                    window.carregarAtividadesAluno();
                }
            }
        } catch (e) { console.error("Erro ao carregar perfil:", e); }
    };

    window.exibirAlertaAud = (titulo, msg, tipo = 'info') => {
        const modal = document.getElementById('modal-alerta-aud');
        const icon = document.getElementById('alerta-aud-icon');
        if(!modal) return;
        document.getElementById('alerta-aud-titulo').innerText = titulo;
        document.getElementById('alerta-aud-msg').innerText = msg;
        icon.innerHTML = tipo === 'sucesso' ? '<i class="fa-solid fa-circle-check"></i>' : '<i class="fa-solid fa-circle-exclamation"></i>';
        icon.style.color = '#003058';
        modal.style.display = 'flex';
    };

    window.fecharAlertaAud = () => {
        const modal = document.getElementById('modal-alerta-aud');
        if(modal) modal.style.display = 'none';
    };

    window.formatarTempoExterno = (segundosTotal) => {
        const mins = Math.floor(segundosTotal / 60);
        const segs = segundosTotal % 60;
        return `${mins.toString().padStart(2, '0')}:${segs.toString().padStart(2, '0')}`;
    };

   window.switchTabAlunoAud = (tab) => {
        const player = document.getElementById('player-aluno');
        if (player) { player.pause(); player.currentTime = 0; }
        
        document.querySelectorAll('.tab-btn-aluno').forEach(b => b.classList.remove('active'));
        const btn = document.getElementById(`btn-tab-${tab}`);
        if(btn) btn.classList.add('active');
        
        paginaAtualRecebidas = 1;
        paginaAtualEnviadas = 1;
        modoVisualizacao = false;

        if(tab === 'recebidas') {
            document.getElementById('view-lista-recebidas').style.display = 'block';
            document.getElementById('view-lista-enviadas').style.display = 'none';
            window.carregarAtividadesAluno();
        } else {
            document.getElementById('view-lista-recebidas').style.display = 'none';
            document.getElementById('view-lista-enviadas').style.display = 'block';
            window.carregarMinhasRespostas();
        }
    };

    window.carregarAtividadesAluno = async () => {
        const container = document.getElementById('lista-recebidas-aud');
        container.innerHTML = '<div class="loader-aud"><div class="spinner-aud"></div></div>';
        try {
            const idAluno = auth.currentUser?.uid;

            // 1. Busca todas as atividades auditivas
            const qAtividades = query(collection(db, "atividades_enviadas"), where("tipo", "==", "auditiva"));
            const snapAtividades = await getDocs(qAtividades);
            const todasAtividades = snapAtividades.docs.map(d => ({ id: d.id, ...d.data() }));

            // 2. Busca o que o aluno já respondeu
            const qRespondidas = query(collection(db, "respostas_alunos"), where("alunoId", "==", idAluno), where("tipo", "==", "auditiva"));
            const snapRespondidas = await getDocs(qRespondidas);
            const idsRespondidos = snapRespondidas.docs.map(d => String(d.data().atividadeId).trim());

            // 3. Filtra e Ordena com Lógica de Atualização
            const respostasRaw = snapRespondidas.docs.map(d => d.data());
            
            cachePendentes = todasAtividades.filter(atv => {
                const semAtv = String(atv.semestre).trim();
                const semAlu = String(dadosTurmaAluno?.semestre || "").trim();
                if (semAtv !== semAlu) return false;

                const idLimpo = String(atv.id).trim();
                const jaFez = idsRespondidos.includes(idLimpo);

                if (!jaFez) return true;

                // Lógica de Atividade Atualizada pelo Professor
                const minhaResposta = respostasRaw.find(r => String(r.atividadeId).trim() === idLimpo);
                const dataEntregaAluno = minhaResposta?.dataEntrega?.seconds || 0;
                const dataAtualizacaoProf = atv.dataEnvio?.seconds || 0;

                return dataAtualizacaoProf > dataEntregaAluno;
            }).sort((a, b) => {
                const dataA = a.prazo ? new Date(a.prazo) : new Date(0);
                const dataB = b.prazo ? new Date(b.prazo) : new Date(0);
                return dataB - dataA;
            });

            // Guardar respostas para conferência visual no map
            window.respostasAuditivaCache = respostasRaw;

            const limiteRecebidas = window.innerWidth <= 768 ? 8 : 9;
            const totalPaginas = Math.ceil(cachePendentes.length / limiteRecebidas);
            const inicio = (paginaAtualRecebidas - 1) * limiteRecebidas;
            const fim = inicio + limiteRecebidas;
            const itensPagina = cachePendentes.slice(inicio, fim);

            if (cachePendentes.length === 0) {
                container.innerHTML = '<p class="status-msg">Nenhuma atividade pendente para seu semestre.</p>';
                return;
            }

            let html = itensPagina.map(atv => {
                const expirada = atv.prazo && (new Date() > new Date(atv.prazo + 'T23:59:59'));
                const idLimpo = String(atv.id).trim();
                
                // Verifica se é uma atividade já feita que foi atualizada
                const minhaResp = (window.respostasAuditivaCache || []).find(r => String(r.atividadeId).trim() === idLimpo);
                const jaFez = !!minhaResp;
                const dataEntregaAluno = minhaResp?.dataEntrega?.seconds || 0;
                const dataAtualizacaoProf = atv.dataEnvio?.seconds || 0;
                const houveAtualizacao = jaFez && (dataAtualizacaoProf > dataEntregaAluno);

                const corBorda = expirada ? '#cbd5e1' : (houveAtualizacao ? '#f59e0b' : '#003058');

                return `
                <div class="card-atv-aluno ${expirada ? 'atv-expirada' : ''}" style="border-left-color: ${corBorda}; padding: 6px 12px; min-height: 45px; display: flex; align-items: center; justify-content: space-between; gap: 10px; ${window.innerWidth <= 768 ? 'flex-direction: row !important; width: 100%;' : ''}" onclick="window.confirmarInicioAtividadeAud('${atv.id}')">
                    <div style="display: flex; align-items: center; gap: 8px; flex: 1; min-width: 0; text-align: left;">
                        <h3 class="atv-title" style="margin: 0; font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; text-align: left; ${expirada ? 'color:#94a3b8;' : ''}">${atv.titulo}</h3>
                        ${houveAtualizacao ? '<span style="background:#f59e0b; color:white; font-size:8px; padding:2px 6px; border-radius:4px; font-weight:800; animation: pulse 2s infinite; flex-shrink: 0;">ATUALIZADA</span>' : ''}
                    </div>
                    <div style="display: flex; align-items: center; flex-shrink: 0; margin-left: auto; gap: ${window.innerWidth <= 768 ? '3px' : '12px'};">
                        <span class="tag-semestre" style="background: ${corBorda}; font-size: 9px; padding: 3px 6px; border-radius: 4px; font-weight: 700; white-space: nowrap; margin-right: 0;">
                            ${atv.prazo ? atv.prazo.split('-').reverse().join('/') : 'Sem prazo'}
                        </span>
                        <i class="fa-solid ${expirada ? 'fa-circle-xmark' : 'fa-headphones'} play-icon-aud" style="color: ${corBorda}; font-size: 16px; margin-left: 0;"></i>
                    </div>
                </div>`;
            }).join('');

            html += window.renderPaginacao(totalPaginas, paginaAtualRecebidas, 'Recebidas');
            container.innerHTML = html;
        } catch(e) { console.error(e); }
    };

    window.carregarMinhasRespostas = async () => {
        const container = document.getElementById('lista-enviadas-aluno');
        container.innerHTML = '<div class="loader-aud"><div class="spinner-aud"></div></div>';
        try {
            const idAluno = auth.currentUser?.uid;
            const q = query(collection(db, "respostas_alunos"), where("alunoId", "==", idAluno), where("tipo", "==", "auditiva"));
            const snap = await getDocs(q);
            const dados = snap.docs.map(d => d.data());

            // Garante que o cache de atividades originais também seja carregado para pegar os áudios
            const qAtvs = query(collection(db, "atividades_enviadas"), where("tipo", "==", "auditiva"));
            const snapAtvs = await getDocs(qAtvs);
            cachePendentes = snapAtvs.docs.map(d => ({ id: d.id, ...d.data() }));

           const limiteEnviadas = window.innerWidth <= 768 ? 5 : 9;
            const totalPaginas = Math.ceil(dados.length / limiteEnviadas);
            const inicio = (paginaAtualEnviadas - 1) * limiteEnviadas;
            const fim = inicio + limiteEnviadas;
            const itensPagina = dados.slice(inicio, fim);

            if (dados.length === 0) {
                container.innerHTML = '<p class="status-msg">Nenhuma atividade enviada ainda.</p>';
                return;
            }
            atividadesEnviadasCache = dados; // Alimenta o cache para a revisão
            let html = itensPagina.map(r => {
                const isMob = window.innerWidth <= 768;
                return `
                <div class="card-atv-aluno enviada-aud" style="padding: ${isMob ? '10px' : '6px'} 12px; display: flex; ${isMob ? 'flex-direction: column; align-items: flex-start;' : 'align-items: center; justify-content: space-between;'} gap: 8px; width: 100%; box-sizing: border-box; min-height: 45px; border-left-color: #003058;">
                    
                    <h3 class="atv-title" style="margin: 0; ${isMob ? 'width: 100%;' : 'flex: 1;'} font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; text-align: left;">
                        ${r.titulo}
                    </h3>
                    
                    <div style="display: flex; align-items: center; ${isMob ? 'justify-content: flex-end; width: 100%;' : 'gap: 15px; flex-shrink: 0;'}">
                        <div style="display: flex; align-items: center; gap: ${isMob ? '8px' : '12px'};">
                            <div class="tempo-tag-card" style="font-size: 10px; white-space: nowrap;">
                                <i class="fa-regular fa-clock"></i> ${r.tempoGasto || '00:00'}
                            </div>
                            <div class="tempo-tag-card" style="color: #059669; font-size: 10px; white-space: nowrap;">
                                <i class="fa-solid fa-headphones"></i> ${r.tempoAudio || '00:00'}
                            </div>
                            <span class="nota-tag" style="font-size: 9px; padding: 3px 6px; white-space: nowrap; background: #003058; color: #fff; border-radius: 4px; font-weight: 700;">
                                NOTA: ${r.nota}
                            </span>
                        </div>

                        <button class="btn-olho-revisao" onclick="window.revisarAtividadeAud('${r.atividadeId}')" style="background: #003058; border: none; width: 26px; height: 26px; border-radius: 6px; color: #fff; cursor: pointer; display: flex; align-items: center; justify-content: center; flex-shrink: 0; ${isMob ? 'margin-left: 8px;' : ''}">
                            <i class="fa-solid fa-eye" style="font-size: 11px;"></i>
                        </button>
                    </div>
                </div>`;
            }).join('');

            html += window.renderPaginacao(totalPaginas, paginaAtualEnviadas, 'Enviadas');
            container.innerHTML = html;
        } catch(e) { console.error(e); }
    };

    window.confirmarInicioAtividadeAud = (id) => {
        atividadeAtual = cachePendentes.find(a => a.id === id);
        if (!atividadeAtual) return;

        const hoje = new Date();
        hoje.setHours(0, 0, 0, 0);
        const dataPrazo = new Date(atividadeAtual.prazo + 'T23:59:59');

        if (hoje > dataPrazo) {
            window.exibirAlertaAud("Prazo Encerrado", "Esta atividade expirou.");
            return;
        }

        document.getElementById('modal-aviso-cronometro').style.display = 'flex';
    };

    window.começarDeVezAud = async () => {
        const modalAviso = document.getElementById('modal-aviso-cronometro');
        const modalContent = modalAviso.querySelector('.modal-content-aud');
        const conteudoOriginal = modalContent.innerHTML;

        modalContent.innerHTML = `
            <div class="loader-aud">
                <div class="spinner-aud"></div>
            </div>
            <p id="status-load-aud" style="color:#003058; font-weight:700; margin-top:10px;">Carregando áudios...</p>
        `;

        try {
            modoVisualizacao = false;
            respostasAlun = {};
            indiceQuestaoAtiva = 0;

            const audiosParaCarregar = atividadeAtual.questoes
                .filter(q => q.audioQuestao)
                .map(q => q.audioQuestao);
            
            if (atividadeAtual.audioGeral) {
                audiosParaCarregar.push(atividadeAtual.audioGeral);
            }

            if (audiosParaCarregar.length > 0) {
                let carregados = 0;
                const total = audiosParaCarregar.length;
                const statusTxt = document.getElementById('status-load-aud');

                const promessas = audiosParaCarregar.map(url => {
                    return new Promise((resolve, reject) => {
                        const a = new Audio();
                        a.src = url;
                        a.preload = "auto";
                        
                        a.oncanplaythrough = () => {
                            carregados++;
                            if(statusTxt) statusTxt.innerText = `Carregando áudios (${carregados}/${total})`;
                            resolve();
                        };
                        
                        a.onerror = () => {
                            console.warn("Falha ao carregar um dos áudios:", url);
                            resolve(); // Resolve para não travar a atividade, mas loga o erro
                        };

                        // Timeout de segurança para não travar o aluno se a rede oscilar
                        setTimeout(resolve, 10000);
                    });
                });

                await Promise.all(promessas);
            }

            modalAviso.style.display = 'none';
            modalContent.innerHTML = conteudoOriginal;

           tempoInicio = Date.now();
            // Recupera o tempo já ouvido desta atividade específica ou começa em 0
            tempoAudioAcumulado = recuperarProgressoAudioLocal(atividadeAtual.id); 
            document.getElementById('atv-titulo-exec').innerText = atividadeAtual.titulo;

            // Bloqueio de segurança: Esconde o botão de script durante a execução da atividade
            const btnScript = document.getElementById('btn-ver-script-aud');
            if (btnScript) btnScript.style.display = 'none';

            if (intervaloCronometro) clearInterval(intervaloCronometro);
            const display = document.getElementById('tempo-cronometro');
            const displayAudio = document.getElementById('tempo-audio-escutado');
            
            intervaloCronometro = setInterval(() => {
                const decorrido = Math.floor((Date.now() - tempoInicio) / 1000);
                if(display) display.innerText = window.formatarTempoExterno(decorrido);
                if(displayAudio) displayAudio.innerText = window.formatarTempoExterno(Math.floor(tempoAudioAcumulado));
            }, 1000);

            // Configuração Permanente do Player (Escutômetro funciona em Execução e Revisão)
    const configurarEscutometroPlayer = () => {
        const player = document.getElementById('player-aluno');
        if (!player || player.dataset.escutometroConfigurado) return;

        player.onplay = () => { 
            estaOuvindo = true; 
            ultimoTimeUpdate = player.currentTime; 
        };
        player.onpause = () => { 
            estaOuvindo = false; 
            salvarProgressoAudioLocal(); 
        };
        player.onended = () => { 
            estaOuvindo = false; 
            salvarProgressoAudioLocal(); 
        };
       player.ontimeupdate = () => {
            // Só executa a lógica do escutômetro se NÃO estiver em modo visualização
            if (estaOuvindo && !modoVisualizacao) {
                const delta = player.currentTime - ultimoTimeUpdate;
                if (delta > 0 && delta < 2) { 
                    tempoAudioAcumulado += delta;
                    const displayAudio = document.getElementById('tempo-audio-escutado');
                    if(displayAudio) displayAudio.innerText = window.formatarTempoExterno(Math.floor(tempoAudioAcumulado));

                    acumuladorParaGlobal += delta;
                    if (acumuladorParaGlobal >= 10) {
                        if (typeof window.salvarProgressoAudio === 'function') {
                            window.salvarProgressoAudio(10);
                        }
                        acumuladorParaGlobal = 0;
                    }

                    if (Math.floor(tempoAudioAcumulado) % 5 === 0) salvarProgressoAudioLocal();
                }
                ultimoTimeUpdate = player.currentTime;
            }
        };
        player.dataset.escutometroConfigurado = "true";
    };

    // Chamamos a configuração sempre que renderizamos a questão
    const originalRenderQuestao = window.renderizarQuestaoAtualAud;
    window.renderizarQuestaoAtualAud = () => {
        originalRenderQuestao();
        configurarEscutometroPlayer();
    };

            window.renderizarQuestaoAtualAud();
            document.getElementById('tela-listagem').style.display = 'none';
            document.getElementById('tela-execucao').style.display = 'block';
            window.scrollTo(0,0);

        } catch (error) {
            console.error("Erro no pre-load:", error);
            modalAviso.style.display = 'none';
            modalContent.innerHTML = conteudoOriginal;
            window.exibirAlertaAud("Erro", "Falha ao preparar mídia. Verifique sua internet.");
        }
    };

    window.renderizarQuestaoAtualAud = () => {
        const q = atividadeAtual.questoes[indiceQuestaoAtiva];
        const player = document.getElementById('player-aluno');
        const headerAudio = document.querySelector('.header-fixo-aud');
        const labelAudio = headerAudio ? headerAudio.querySelector('p') : null;

        // Lógica de Prioridade: Áudio Geral > Áudio da Questão
        const urlAudioGeral = atividadeAtual.audioGeral || "";
        const urlAudioQuestao = q ? q.audioQuestao : "";

       if (urlAudioGeral) {
            headerAudio.style.display = 'block';
            if (labelAudio) labelAudio.innerText = "Ouça este áudio para responder às 10 questões";
            if (player.getAttribute('data-current-src') !== urlAudioGeral) {
                player.src = urlAudioGeral;
                player.setAttribute('data-current-src', urlAudioGeral);
                player.load();
            }
        } else if (urlAudioQuestao) {
            // Se não tem geral, usa o da questão específica
            headerAudio.style.display = 'block';
            if (labelAudio) labelAudio.innerText = `Áudio da Questão ${indiceQuestaoAtiva + 1}`;
            player.src = urlAudioQuestao;
            player.load();
        } else {
            // Sem áudio algum
            headerAudio.style.display = 'none';
            player.pause();
            player.src = "";
        }

// Renderizar Nav Pills (Bolinhas de navegação)
        const nav = document.getElementById('nav-questoes-aud');
        if(nav) {
            const isMobile = window.innerWidth <= 768;
            if (isMobile) {
                const questoes = atividadeAtual.questoes;
                let primeiraLinha = '<div style="display:flex; gap:6px; margin-bottom:8px; justify-content: center; width:100%;">';
                let segundaLinha = '<div style="display:flex; gap:6px; justify-content: center; width:100%;">';
                
                questoes.forEach((_, i) => {
                    const btnHtml = `<button class="g-btn-pill ${i === indiceQuestaoAtiva ? 'active' : ''} ${respostasAlun[i] ? 'respondida' : ''}" onclick="window.irParaQuestaoAud(${i})">${i + 1}</button>`;
                    if (i < 5) primeiraLinha += btnHtml;
                    else segundaLinha += btnHtml;
                });
                
                primeiraLinha += '</div>';
                segundaLinha += '</div>';
                nav.innerHTML = `<div style="display:flex; flex-direction:column; width:100%; align-items: center;">${primeiraLinha}${segundaLinha}</div>`;
            } else {
                // Ajuste Desktop: Justificado à esquerda
                nav.style.justifyContent = 'flex-start';
                nav.innerHTML = atividadeAtual.questoes.map((_, i) => `
                    <button class="g-btn-pill ${i === indiceQuestaoAtiva ? 'active' : ''} ${respostasAlun[i] ? 'respondida' : ''}" 
                            onclick="window.irParaQuestaoAud(${i})">${i + 1}</button>
                `).join('');
            }
        }
        // Renderizar Conteúdo
        const container = document.getElementById('questoes-render');
        container.innerHTML = `
            <div class="box-enunciado-render" style="background:#fff; border:2px solid #f1f5f9; border-radius:15px; padding:12px 15px; margin-bottom:12px; box-shadow: 0 4px 10px rgba(0,0,0,0.03); display: flex; align-items: center; min-height: 45px;">
                <div class="texto-enunciado-render" style="color: #003058; font-size: 16px; font-weight: 800; line-height: 1.2; text-align: left; margin: 0; padding: 0; width: 100%; display: block; white-space: normal;">
                    ${q.enunciado.trim()}
                </div>
            </div>
            <div class="container-questao-corpo ${q.imagem ? 'layout-com-foto' : ''}">
                <div class="col-opcoes-questao">
                   <div class="opcoes-lista">
                        ${['A','B','C'].map(letra => {
                            if (!q.opcoes[letra]) return '';
                            let extra = '';
                            let feedbackLabel = '';
                            
                            if (modoVisualizacao) {
                                const marcouEsta = respostasAlun[indiceQuestaoAtiva] === letra;
                                const ehCorreta = letra === q.correta;

                                if (ehCorreta) {
                                    extra = 'correta-view';
                                    feedbackLabel = marcouEsta 
                                        ? '<div class="feedback-msg" style="color:#059669; font-size:10px; font-weight:700; margin-top:4px; text-transform:uppercase;"><i class="fa-solid fa-circle-check"></i> Parabéns! Você acertou esta questão!</div>' 
                                        : '<div class="feedback-msg" style="color:#059669; font-size:10px; font-weight:700; margin-top:4px; text-transform:uppercase;">Alternativa correta.</div>';
                                } else if (marcouEsta) {
                                    extra = 'errada-view';
                                    feedbackLabel = '<div class="feedback-msg" style="color:#dc2626; font-size:10px; font-weight:700; margin-top:4px; text-transform:uppercase;"><i class="fa-solid fa-circle-xmark"></i> Você marcou esta alternativa, porém ela está errada.</div>';
                                }
                            } else if (respostasAlun[indiceQuestaoAtiva] === letra) {
                                extra = 'selected';
                            }

                            let estiloCard = '';
                            let estiloLetra = '';
                            if (extra === 'correta-view') {
                                estiloCard = 'border-color:#10b981; background:#ecfdf5;';
                                estiloLetra = 'background:#10b981; color:#fff; border-color:#10b981;';
                            } else if (extra === 'errada-view') {
                                estiloCard = 'border-color:#ef4444; background:#fef2f2;';
                                estiloLetra = 'background:#ef4444; color:#fff; border-color:#ef4444;';
                            }

                            return `
                                <div class="opcao-card ${extra}" onclick="${modoVisualizacao ? '' : `window.setRespAud('${letra}')`}" style="${estiloCard}">
                                    <div class="letra-indicador" style="${estiloLetra}">${letra}</div>
                                    <div style="flex:1;">
                                        <div class="texto-opcao">${q.opcoes[letra]}</div>
                                        ${feedbackLabel}
                                    </div>
                                </div>`;
                        }).join('')}
                    </div>
        `;

        const totalQuestoes = atividadeAtual.questoes.length;
        document.getElementById('btn-prev-aud').disabled = (indiceQuestaoAtiva === 0);
        
        const containerSetas = document.querySelector('.container-navegacao-setas');
        if (containerSetas) {
            containerSetas.style.display = totalQuestoes > 1 ? 'flex' : 'none';
        }

        const isUltima = (indiceQuestaoAtiva === totalQuestoes - 1);
        document.getElementById('btn-next-aud').style.display = isUltima ? 'none' : 'flex';
        document.getElementById('area-botao-finalizar').style.display = (isUltima && !modoVisualizacao) ? 'block' : 'none';
    };

    window.irParaQuestaoAud = (i) => {
        indiceQuestaoAtiva = i;
        window.renderizarQuestaoAtualAud();
    };

    window.navegarAud = (dir) => {
        indiceQuestaoAtiva += dir;
        window.renderizarQuestaoAtualAud();
    };

    window.setRespAud = (letra) => {
        respostasAlun[indiceQuestaoAtiva] = letra;
        window.renderizarQuestaoAtualAud();
    };

    window.finalizarEResponder = async () => {
        if (!atividadeAtual) return;
        const numQuestoes = atividadeAtual.questoes.length;
        if(Object.keys(respostasAlun).length < numQuestoes) {
            window.exibirAlertaAud("Atenção", "Por favor, responda todas as perguntas antes de enviar.");
            return;
        }

       // Interrompe o player sem resetar o src imediatamente para evitar quebra de promessa no notebook
        const player = document.getElementById('player-aluno');
        if (player) {
            player.pause();
        }

        try {
            // Mostra loader ou feedback visual de envio
            document.getElementById('area-botao-finalizar').innerHTML = '<div class="loader-aud"><div class="spinner-aud"></div></div>';

            const segundosParaSalvar = Math.floor(tempoAudioAcumulado);
            
            // 1. Processo de salvamento das métricas do Escutômetro
            if (segundosParaSalvar > 0) {
                const hoje = new Date();
                const dom = new Date(hoje);
                dom.setDate(hoje.getDate() - hoje.getDay());
                dom.setHours(0, 0, 0, 0);
                const inicioSemanaTs = dom.getTime();
                const docIdM = `${auth.currentUser.uid}_${inicioSemanaTs}`;
                const refMetrica = doc(db, "metricas_estudo", docIdM);
                
                try {
                    const snapMetrica = await getDoc(refMetrica);
                    if (snapMetrica.exists()) {
                        const totalAnterior = snapMetrica.data().segundosOuvidos || 0;
                        const { updateDoc } = window.fsMethods;
                        await updateDoc(refMetrica, { segundosOuvidos: totalAnterior + segundosParaSalvar });
                    } else {
                        const { setDoc } = window.fsMethods;
                        await setDoc(refMetrica, {
                            alunoId: auth.currentUser.uid,
                            dataInicioSemana: inicioSemanaTs,
                            segundosOuvidos: segundosParaSalvar,
                            tipo: "escutometro"
                        });
                    }
                    localStorage.removeItem(`escutometro_${atividadeAtual.id}`);
                } catch (errMetrica) {
                    console.warn("Erro ao salvar métrica, prosseguindo com envio da resposta:", errMetrica);
                }
            }

            // 2. Preparação dos dados da resposta
            if (intervaloCronometro) clearInterval(intervaloCronometro);
            const tempoGastoSegundos = Math.floor((Date.now() - tempoInicio) / 1000);
            const tempoFinalFormatado = window.formatarTempoExterno(tempoGastoSegundos);
            const tempoAudioFormatado = window.formatarTempoExterno(Math.floor(tempoAudioAcumulado));

            let acertos = 0;
            const totalQuestoes = atividadeAtual.questoes.length;
            atividadeAtual.questoes.forEach((q, i) => {
                if(respostasAlun[i] === q.correta) acertos++;
            });

            const notaFinal = ((acertos / totalQuestoes) * 10).toFixed(1).toString();

            const dados = {
                alunoId: String(auth.currentUser.uid).trim(),
                atividadeId: String(atividadeAtual.id).trim(),
                titulo: String(atividadeAtual.titulo).trim(),
                tipo: "auditiva", 
                nota: notaFinal,
                tempoGasto: tempoFinalFormatado,
                tempoAudio: tempoAudioFormatado,
                semestre: String(dadosTurmaAluno?.semestre || "").trim(),
                turma: String(dadosTurmaAluno?.senha || "").trim(),
                respostas: respostasAlun,
                audioGeral: atividadeAtual.audioGeral || "", 
                questoesOriginais: atividadeAtual.questoes, 
                dataEntrega: serverTimestamp()
            };

            // 3. Envio da Atividade com verificação de duplicidade
            const qExistente = query(
                collection(db, "respostas_alunos"),
                where("alunoId", "==", String(auth.currentUser.uid).trim()),
                where("atividadeId", "==", String(atividadeAtual.id).trim())
            );
            
            const snapExistente = await getDocs(qExistente);

            if (!snapExistente.empty) {
                const docId = snapExistente.docs[0].id;
                const { updateDoc } = window.fsMethods;
                await updateDoc(doc(db, "respostas_alunos", docId), dados);
            } else {
                await addDoc(collection(db, "respostas_alunos"), dados);
            }

            // Limpa o player definitivamente após o sucesso do banco
            if (player) { player.src = ""; player.load(); }
            const mensagemSucesso = `
                Parabéns! Você concluiu a atividade.
                
                ⏱️ Tempo: ${tempoFinalFormatado}
                🎯 Nota: ${notaFinal}
            `;
           window.exibirAlertaAud("Atividade Finalizada!", mensagemSucesso, "sucesso");
            
            // Salva o progresso final antes de fechar a tela
            salvarProgressoAudioLocal();
            
            atividadeAtual = null;
            respostasAlun = {};
            document.getElementById('tela-execucao').style.display = 'none';
            document.getElementById('tela-listagem').style.display = 'block';
            await window.carregarAtividadesAluno();
            window.switchTabAlunoAud('enviadas');
        } catch (e) {
            console.error("Erro ao salvar:", e);
            window.exibirAlertaAud("Erro", "Falha na conexão. Tente novamente.");
        }
    };

    window.renderPaginacao = (total, atual, tipo) => {
        if (total <= 1) return '';
        let botoes = '';
        for (let i = 1; i <= total; i++) {
            botoes += `<button class="page-btn ${i === atual ? 'active' : ''}" onclick="window.mudarPagina${tipo}(${i})">${i}</button>`;
        }
        return `<div class="paginacao-wrap">${botoes}</div>`;
    };

    window.mudarPaginaRecebidas = (p) => { paginaAtualRecebidas = p; window.carregarAtividadesAluno(); };
    window.mudarPaginaEnviadas = (p) => { paginaAtualEnviadas = p; window.carregarMinhasRespostas(); };

    setTimeout(buscarDadosContexto, 300);

    return `
    <style>
    /* ============================================================
       ESTILO UNIFICADO AUDITIVA (BASEADO NA GRAMÁTICA)
       ============================================================ */
    
   .aud-aluno-wrap { padding: 12px; font-family: 'Inter', sans-serif; background: transparent; }

    /* --- LISTAGEM DE ATIVIDADES --- */
    .card-atv-aluno { 
        background: #fff; 
        padding: 15px; 
        border-radius: 12px; 
        margin-bottom: 10px; 
        display: flex; 
        align-items: center; 
        border-left: 5px solid #003058; 
        box-shadow: 0 2px 5px rgba(0,0,0,0.05); 
        cursor: pointer; 
        transition: 0.2s;
        width: 100%;
        box-sizing: border-box;
    }

    @media (max-width: 768px) {
        .aud-aluno-wrap { display: flex; flex-direction: column; align-items: flex-start; }
        .card-atv-aluno { width: 100% !important; max-width: none !important; box-sizing: border-box; }
        #tela-listagem { display: flex; flex-direction: column; align-items: flex-start; text-align: left; width: 100%; }
        .tabs-header { justify-content: flex-start !important; gap: 10px; border-bottom: 1px solid #e2e8f0; width: 100%; }
        .tab-btn-aluno { flex: none; text-align: left; }
        #view-lista-recebidas, #view-lista-enviadas { width: 100%; }
    }

    /* Padrão Desktop: alinhado à esquerda e linha 100% */
    .tabs-header { display: flex; gap: 20px; border-bottom: 1px solid #e2e8f0; margin-bottom: 25px; width: 100%; }
    .tab-btn-aluno { padding: 10px 15px; border: none; background: none; font-weight: 700; color: #94a3b8; cursor: pointer; transition: 0.2s; }
    .tab-btn-aluno.active { color: #003058; border-bottom: 3px solid #003058; }
    .card-atv-aluno:hover { transform: translateY(-2px); }
    .card-atv-aluno.atv-expirada { opacity: 0.6; cursor: not-allowed !important; border-left-color: #cbd5e1; }
    .card-atv-aluno.enviada-aud { 
        cursor: default; 
        flex-wrap: wrap; 
        gap: 10px;
    }

    .atv-title { 
        margin: 0; 
        font-size: 14px; 
        color: #003058; 
        font-weight: 700; 
        flex: 1; 
        min-width: 200px; /* Garante que o título não esprema os botões */
    }
    .tag-semestre { font-size: 11px; background: #003058; color: #ffffff; padding: 5px 10px; border-radius: 6px; font-weight: 700; white-space: nowrap; margin-right: 15px; }
    .atv-expirada .tag-semestre { background: #94a3b8 !important; }

    /* --- TABS --- */
    .tabs-header { display: flex; gap: 20px; border-bottom: 1px solid #e2e8f0; margin-bottom: 25px; width: 100%; }
    .tab-btn-aluno { padding: 10px 15px; border: none; background: none; font-weight: 700; color: #94a3b8; cursor: pointer; position: relative; transition: 0.2s; }
    .tab-btn-aluno.active { color: #003058; }
    .tab-btn-aluno.active { color:#003058; border-bottom:3px solid #003058; }

    /* --- HEADER DA EXECUÇÃO (CRONÔMETRO E PLAYER) --- */
    .header-fixo-aud { background: #fff; padding: 20px; border-radius: 16px; box-shadow: 0 4px 12px rgba(0,0,0,0.05); margin-bottom: 20px; border: 1px solid #f1f5f9; }
    .header-resolver-top { display: flex; align-items: center; background: #003058; padding: 10px 15px; border-radius: 12px; margin-bottom: 12px; color: #fff; gap: 15px; }
    .header-resolver-titulo { font-size: 14px; font-weight: 700; flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .cronometro-box { font-size: 12px; background: rgba(255,255,255,0.2); padding: 5px 10px; border-radius: 8px; font-weight: 700; }
    
    #player-aluno { width: 100%; height: 40px; border-radius: 8px; background: #f1f5f9; }

    /* --- NAVEGAÇÃO POR QUESTÕES (PILLS) --- */
   .nav-questoes-container { display: flex; gap: 6px; margin-bottom: 12px; padding-bottom: 5px; align-items: center; justify-content: center; width: 100%; }
        .g-btn-pill { min-width: 34px; height: 34px; border-radius: 8px; border: 1px solid #e2e8f0; background: #fff; font-weight: 700; cursor: pointer; transition: 0.2s; flex-shrink: 0; }
    .g-btn-pill.active { background: #003058; color: #fff; border-color: #003058; }
    .g-btn-pill.respondida:not(.active) { background: #e2e8f0; color: #003058; }

    /* --- RENDERIZAÇÃO DA QUESTÃO --- */
    .box-enunciado-render { background: #fff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 15px; margin-bottom: 12px; }
    .texto-enunciado-render { color: #1e293b; font-weight: 600; font-size: 14px; line-height: 1.5; white-space: pre-wrap; }
    
    .container-questao-corpo { display: flex; gap: 12px; }
    .col-opcoes-questao { flex: 1.2; width: 100%; }
    .col-foto-questao { flex: 0.8; }
    .img-questao-render { width: 100%; max-height: 220px; border-radius: 8px; object-fit: contain; border: 1px solid #e2e8f0; background: #fff; }
    
    .opcoes-lista { display: flex; flex-direction: column; gap: 8px; }
    .opcao-card { display: flex; align-items: center; padding: 12px; background: #fff; border: 2px solid #f1f5f9; border-radius: 10px; cursor: pointer; font-size: 13px; transition: 0.2s; }
    .opcao-card:hover { border-color: #cbd5e1; background: #f8fafc; }
    .opcao-card.selected { border-color: #003058; background: #f0f7ff; }
    
    .letra-indicador { font-weight: 900; background: #f1f5f9; width: 26px; height: 26px; border-radius: 50%; display: flex; align-items: center; justify-content: center; margin-right: 10px; font-size: 11px; color: #003058; border: 1px solid #e2e8f0; flex-shrink: 0; }
    .selected .letra-indicador { background: #003058; color: #fff; border-color: #003058; }

    /* --- BOTÕES DE AÇÃO (INICIAR/FINALIZAR/MODAL) --- */
    .btn-finalizar-atv-aud { 
        width: 100%; 
        background: #003058; 
        color: #fff; 
        border: none; 
        height: 48px; 
        border-radius: 12px; 
        font-weight: 800; 
        font-size: 15px; 
        cursor: pointer; 
        transition: 0.3s; 
        box-shadow: 0 4px 12px rgba(0,48,88,0.2); 
        display: flex; 
        align-items: center; 
        justify-content: center;
        gap: 10px;
    }
    .btn-finalizar-atv-aud:hover { transform: translateY(-2px); box-shadow: 0 6px 15px rgba(0,48,88,0.3); background: #004075; }

    .btn-modal-aud { width: 100%; padding: 14px; background: #003058; color: #fff; border: none; border-radius: 12px; font-weight: 700; cursor: pointer; margin-top: 20px; }

    /* --- NAVEGAÇÃO SETAS --- */
    .container-navegacao-setas { display: flex; justify-content: center; align-items: center; gap: 40px; margin-top: 15px; }
    .btn-seta-nav { background: #fff; border: 1px solid #e2e8f0; width: 45px; height: 45px; border-radius: 50%; color: #003058; font-size: 18px; cursor: pointer; display: flex; align-items: center; justify-content: center; box-shadow: 0 2px 4px rgba(0,0,0,0.05); transition: 0.2s; }
    .btn-seta-nav:disabled { opacity: 0.3; cursor: not-allowed; }
    .btn-seta-nav:hover:not(:disabled) { background: #f1f5f9; }

   @media (min-width: 769px) {
        .col-opcoes-questao {
            margin-bottom: 16px;
        }
        .container-navegacao-setas {
            margin-bottom: 16px;
        }
        .area-botao-finalizar {
            margin-top: 0;
        }
    }

    /* --- STATUS E NOTAS (LISTA ENVIADAS) --- */
    .status-nota-wrap { 
        display: flex; 
        align-items: center; 
        gap: 12px; 
        margin-left: auto;
    }
    .nota-tag { background: #003058; color: #fff; font-size: 10px; padding: 4px 10px; border-radius: 6px; font-weight: 800; }
    .tempo-tag-card { font-size: 10px; color: #64748b; font-weight: 700; display: flex; align-items: center; gap: 4px; }
    .play-icon-aud { color: #003058; font-size: 24px; }
    .check-icon-aud { color: #003058; font-size: 20px; }

    /* --- MODAIS --- */
    .modal-aud { position: fixed; inset: 0; background: rgba(0,48,88,0.4); backdrop-filter: blur(4px); display: none; align-items: center; justify-content: center; z-index: 9999; padding: 20px; }
    .modal-content-aud { background: #fff; padding: 30px; border-radius: 24px; text-align: center; width: 100%; max-width: 380px; box-shadow: 0 20px 25px -5px rgba(0,0,0,0.1); }

    /* --- PAGINAÇÃO --- */
    @media (min-width: 769px) {
        #view-lista-recebidas, #view-lista-enviadas {
            position: relative;
            min-height: 540px; 
        }

        .paginacao-wrap {
            display: flex;
            justify-content: center;
            gap: 8px;
            position: absolute;
            bottom: -5px; /* MEXA AQUI: Aumente para subir, diminua para descer */
            left: 0;
            right: 0;
            height: 40px;
        }
    }

    @media (max-width: 768px) {
        .paginacao-wrap { 
            display: flex; 
            justify-content: center; 
            gap: 8px; 
            margin-top: 20px; 
            padding-bottom: 20px; 
        }
    }
    .page-btn { padding: 8px 14px; border: 1px solid #e2e8f0; background: #fff; border-radius: 8px; cursor: pointer; font-weight: 700; color: #003058; transition: 0.2s; }
    .page-btn.active { background: #003058; color: #fff; border-color: #003058; }

    /* --- LOADERS --- */
    .loader-aud { display: flex; justify-content: center; padding: 50px; }
    .spinner-aud { width: 40px; height: 40px; border: 4px solid #f1f5f9; border-top: 4px solid #003058; border-radius: 50%; animation: spinAud 1s linear infinite; }
    @keyframes spinAud { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }

    /* --- MOBILE 100% RESPONSIVO --- */
    @media (max-width: 768px) {
            .aud-aluno-wrap { padding: 8px; }
            .tabs-header { gap: 10px; justify-content: space-around; }
            .tab-btn-aluno { font-size: 13px; padding: 10px 5px; flex: 1; }
            .card-atv-aluno { flex-direction: column; align-items: flex-start; gap: 10px; }
            .header-resolver-top { flex-direction: column; align-items: flex-start; gap: 10px; padding: 15px; }
            .container-questao-corpo.layout-com-foto { flex-direction: column-reverse; gap: 15px; }
            .col-foto-questao { width: 100%; display: flex; justify-content: center; }
            .img-questao-render { max-height: 200px; width: auto; max-width: 100%; }
            .opcao-card { padding: 15px 10px; }
            .texto-opcao { font-size: 12px; }
            .container-navegacao-setas { margin-bottom: 20px; gap: 60px; }
            #area-botao-finalizar { margin-top: 20px; padding-bottom: 30px; }
            .btn-finalizar-atv-aud { height: 55px; font-size: 14px; }
            #btn-ver-script-aud { 
                padding: 0 8px !important; 
                font-size: 9px !important; 
                height: 30px !important;
            }
            .modal-content-aud { padding: 20px; width: 90%; }
            .g-btn-pill { min-width: 42px; height: 42px; font-size: 14px; }
            .nav-questoes-container { justify-content: center !important; overflow-x: visible !important; }
        }
.header-fixo-aud { transition: all 0.3s ease; }
    .btn-voltar-topo { background: none; border: none; color: #fff; cursor: pointer; font-size: 18px; }
    
</style>

    <div class="aud-aluno-wrap">
    <div id="modal-aviso-cronometro" class="modal-aud" style="display:none;">
        <div class="modal-content-aud">
            <div style="font-size:35px; color:#003058; margin-bottom:15px;"><i class="fa-solid fa-stopwatch"></i></div>
            <h2 style="color:#003058; font-size:20px; margin-bottom:10px; font-weight:800;">Tudo pronto?</h2>
            <p style="color:#64748b; font-size:14px; margin-bottom:25px; line-height:1.5;">Ao iniciar, seu tempo de resolução será contabilizado para o professor.</p>
            <button class="btn-finalizar-atv-aud" onclick="window.começarDeVezAud()">INICIAR ATIVIDADE</button>
            <button onclick="document.getElementById('modal-aviso-cronometro').style.display='none'" style="background:none; border:none; color:#94a3b8; margin-top:15px; font-weight:600; cursor:pointer;">Agora não</button>
        </div>
    </div>

    <div id="modal-alerta-aud" class="modal-aud" style="display:none;">
        <div class="modal-content-aud">
            <div id="alerta-aud-icon" style="font-size:40px; margin-bottom:15px;"></div>
            <h2 id="alerta-aud-titulo" style="color:#003058; font-size:20px; font-weight:800;"></h2>
            <p id="alerta-aud-msg" style="color:#64748b; font-size:14px; margin-top:10px;"></p>
            <button class="btn-modal-aud" onclick="window.fecharAlertaAud()">OK</button>
        </div>
    </div>

<div id="tela-listagem" style="width: 100%; box-sizing: border-box;">
        <h1 style="color:#003058; font-size:24px; font-weight:900; margin-bottom: 2px; ${window.innerWidth <= 768 ? 'text-align: left;' : ''}">AUDITIVAS</h1>
        <p style="color:#94a3b8; font-size:14px; margin-bottom: 20px; ${window.innerWidth <= 768 ? 'text-align: left;' : ''}">Pratique sua compreensão auditiva</p>
        
        <div class="tabs-header" style="display:flex; border-bottom:1px solid #e2e8f0; margin-bottom:15px; width: 100%;">
            <button id="btn-tab-recebidas" class="tab-btn-aluno active" onclick="window.switchTabAlunoAud('recebidas')">Recebidas</button>
            <button id="btn-tab-enviadas" class="tab-btn-aluno" onclick="window.switchTabAlunoAud('enviadas')">Enviadas</button>
        </div>

        <div id="view-lista-recebidas">
            <div id="lista-recebidas-aud"></div>
        </div>

        <div id="view-lista-enviadas" style="display:none;">
            <div id="lista-enviadas-aluno"></div>
        </div>
    </div>

    <div id="tela-execucao" style="display:none;">
        <div class="header-resolver-top" style="${window.innerWidth <= 768 ? 'display: flex; flex-direction: column; align-items: flex-start; padding: 15px; gap: 10px;' : 'display: flex; align-items: center; justify-content: space-between;'}">
            
            <div style="display: flex; align-items: center; gap: 12px; flex: 1; width: 100%;">
                <button class="btn-voltar-topo" style="flex-shrink: 0; ${window.innerWidth <= 768 ? 'display: none;' : ''}" onclick="const p = document.getElementById('player-aluno'); if(p){p.pause(); p.currentTime=0;} modoVisualizacao = false; document.getElementById('tela-execucao').style.display='none'; document.getElementById('tela-listagem').style.display='block'; const cb = document.querySelector('.cronometro-box'); if(cb) cb.style.display='block'; const eb = document.querySelector('.escutometro-box'); if(eb) eb.style.display='block';"><i class="fa-solid fa-arrow-left"></i></button>
               <div id="atv-titulo-exec" class="header-resolver-titulo" style="margin: 0; ${window.innerWidth <= 768 ? 'width: 100%; text-align: left; white-space: normal; border-bottom: 1px solid rgba(255,255,255,0.1); padding-bottom: 8px;' : ''}"></div>
            </div>
            
            <div style="${window.innerWidth <= 768 ? 'display: flex; align-items: center; justify-content: space-between; width: 100%;' : 'display: flex; align-items: center; gap: 8px;'}">
                
                <div style="display: flex; align-items: center; gap: 10px;">
                    <button class="btn-voltar-topo" style="flex-shrink: 0; ${window.innerWidth > 768 ? 'display: none;' : ''}" onclick="const p = document.getElementById('player-aluno'); if(p){p.pause(); p.currentTime=0;} modoVisualizacao = false; document.getElementById('tela-execucao').style.display='none'; document.getElementById('tela-listagem').style.display='block'; const cb = document.querySelector('.cronometro-box'); if(cb) cb.style.display='block'; const eb = document.querySelector('.escutometro-box'); if(eb) eb.style.display='block';"><i class="fa-solid fa-arrow-left"></i></button>
                    <div class="escutometro-box" title="Tempo ouvindo áudio" style="font-size: 12px; background: #059669; color: white; padding: 5px 10px; border-radius: 8px; font-weight: 700;">
                        <i class="fa-solid fa-headphones"></i> <span id="tempo-audio-escutado">00:00</span>
                    </div>
                    <div class="cronometro-box" style="font-size: 12px; background: rgba(255,255,255,0.2); padding: 5px 10px; border-radius: 8px; font-weight: 700;"><i class="fa-regular fa-clock"></i> <span id="tempo-cronometro">00:00</span></div>
                </div>

                <button id="btn-ver-script-aud" onclick="window.abrirModalScriptAud()" style="display:none; background:rgba(255,255,255,0.2); color:white; border:none; border-radius:8px; font-weight:800; cursor:pointer; align-items:center; justify-content:center; transition: 0.2s; white-space: nowrap; ${window.innerWidth <= 768 ? 'padding: 0 10px; height: 32px; font-size: 9px;' : 'padding: 0 15px; height: 36px; font-size: 11px;'}">
                    VER TEXTO DO ÁUDIO
                </button>
            </div>
        </div>

        <div class="header-fixo-aud" style="${window.innerWidth <= 768 ? 'padding: 12px 15px;' : ''}">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: ${window.innerWidth <= 768 ? '4px' : '10px'};">
                <p id="label-audio-exec" style="margin:0; font-size:10px; color:#64748b; font-weight:700; text-transform:uppercase;">Áudio da Atividade</p>
            </div>
            <audio id="player-aluno" controls style="width:100%; display: block;">
                <source id="player-aluno-src" src="">
            </audio>
        </div>

        <div id="modal-script-aluno-aud" class="modal-aud" style="display:none;">
            <div class="modal-content-aud" style="max-width: 450px; text-align: left;">
                <h3 style="color:#003058; margin-top:0; font-size:18px; font-weight:800; display:flex; align-items:center; gap:10px;">
                    <i class="fa-solid fa-file-lines" style="color:#003058;"></i> TEXTO DO ÁUDIO
                </h3>
                <div id="script-corpo-texto" style="background:#f8fafc; padding:15px; border-radius:12px; border:1px solid #e2e8f0; font-size:14px; color:#1e293b; line-height:1.6; max-height:350px; overflow-y:auto; white-space:pre-wrap; margin-top:15px; font-family: 'Inter', sans-serif;">
                </div>
                <button class="btn-modal-aud" onclick="window.fecharModalScriptAud()" style="margin-top:20px; background:#003058;">FECHAR</button>
            </div>
        </div>

        <div id="nav-questoes-aud" class="nav-questoes-container"></div>
        
        <div id="questoes-render"></div>

        <div class="container-navegacao-setas">
            <button id="btn-prev-aud" class="btn-seta-nav" onclick="window.navegarAud(-1)"><i class="fa-solid fa-chevron-left"></i></button>
            <button id="btn-next-aud" class="btn-seta-nav" onclick="window.navegarAud(1)"><i class="fa-solid fa-chevron-right"></i></button>
        </div>

        <div id="area-botao-finalizar" style="display:none;">
            <button onclick="window.finalizarEResponder()" class="btn-finalizar-atv-aud">
                FINALIZAR E ENVIAR RESPOSTAS
            </button>
        </div>
    </div>
</div>
    `;
});