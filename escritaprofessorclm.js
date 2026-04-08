window.Router.register('escritaprofessorclm', async () => {
    // Se o professor ATUALIZAR a página (F5), limpamos a importação do banco
    if (performance.navigation.type === performance.navigation.TYPE_RELOAD) {
        localStorage.removeItem('p4f_import_escrita');
    }

    const db = window.db;
    const { 
        collection, getDocs, addDoc, deleteDoc, doc, updateDoc,
        query, where, orderBy, serverTimestamp, limit
    } = window.fsMethods;

    let paginaAtualEscrita = 1;
    const itensPorPagina = 6;
    let propostasCache = [];
    let idEditando = null;
    let paginaAtualRecebidas = 1;
    let recebidasCache = [];
    let paginaAtualCorrigidas = 1;
    let corrigidasCache = [];
    let paginaAtualPendentes = 1;
    let pendentesCache = [];
    const itensPorPaginaCorrigidas = 6;

    // Bloqueio Mobile Reforçado
    setTimeout(() => {
        if (window.innerWidth < 1024 || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) {
            const containerPrincipal = document.getElementById('render-content') || document.querySelector('#app') || document.body;
            if (containerPrincipal) {
                containerPrincipal.innerHTML = `
                    <div style="display:flex; flex-direction:column; align-items:center; justify-content:center; min-height:80vh; padding:20px; text-align:center; font-family:sans-serif; background:#f8fafc; position:fixed; top:0; left:0; width:100%; z-index:99999;">
                        <div style="background:#fff1f1; color:#ef4444; width:80px; height:80px; border-radius:20px; display:flex; align-items:center; justify-content:center; margin-bottom:20px; box-shadow: 0 10px 15px -3px rgba(0,0,0,0.1);">
                            <i class="fa-solid fa-laptop" style="font-size:40px;"></i>
                        </div>
                        <h2 style="color:#003058; margin:0 0 15px 0; font-weight:900; font-size:24px;">Painel Exclusivo para Desktop</h2>
                        <p style="color:#64748b; line-height:1.6; max-width:320px; margin:0 0 30px 0; font-size:16px;">
                            A criação de atividades de <strong>Escrita</strong> requer uma tela maior para melhor organização e visualização. Por favor, acesse através de um computador.
                        </p>
                        <button onclick="window.location.hash='#home'; window.location.reload();" style="background:#003058; color:white; border:none; padding:16px 40px; border-radius:12px; font-weight:800; cursor:pointer; width:100%; max-width:250px; text-transform:uppercase; letter-spacing:1px;">Voltar ao Início</button>
                    </div>
                `;
            }
        }
    }, 50);

    window.mostrarAvisoErro = (mensagem) => {
    const overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.5);display:flex;align-items:center;justify-content:center;z-index:9999;font-family:sans-serif;';
    
    overlay.innerHTML = `
        <div style="background:white;padding:30px;border-radius:20px;max-width:350px;width:90%;text-align:center;box-shadow:0 20px 25px rgba(0,0,0,0.2);">
            <i class="fa-solid fa-circle-exclamation" style="font-size:3rem;color:#dc2626;margin-bottom:15px;"></i>
            <h3 style="margin:0 0 10px 0;color:#003058;">Atenção</h3>
            <p style="color:#64748b;font-size:14px;margin-bottom:20px;">${mensagem}</p>
            <button onclick="this.closest('div').parentElement.remove()" style="padding:10px 20px;border-radius:8px;border:none;background:#003058;color:white;cursor:pointer;font-weight:600;width:100%;">ENTENDIDO</button>
        </div>
    `;
    document.body.appendChild(overlay);
};

    window.confirmarExclusaoModal = (callback) => {
    const overlay = document.createElement('div');
    overlay.className = 'confirm-overlay';
    overlay.innerHTML = `
        <div class="confirm-card">
            <i class="fa-solid fa-triangle-exclamation" style="font-size: 40px; color: #ef4444; margin-bottom: 15px;"></i>
            <h3 style="color:#003058; margin:0;">Tem certeza?</h3>
            <p style="color:#64748b; font-size:14px; margin: 10px 0 0 0;">Esta ação não pode ser desfeita.</p>
            <div class="confirm-buttons">
                <button class="btn-cancel" onclick="this.closest('.confirm-overlay').remove()">CANCELAR</button>
                <button class="btn-confirm-del" id="btn-confirma-agora">EXCLUIR</button>
            </div>
        </div>`;
    document.body.appendChild(overlay);
    document.getElementById('btn-confirma-agora').onclick = () => {
        overlay.remove();
        callback();
    };
};
    
    // --- NAVEGAÇÃO PRINCIPAL ---
    window.switchMainTabEscrita = (tabId) => {
        document.querySelectorAll('.main-tab-btn').forEach(btn => btn.classList.remove('active'));
        document.querySelectorAll('.tab-pane-escrita').forEach(pane => pane.style.display = 'none');
        const btnAtivo = document.getElementById(`tab-btn-${tabId}`);
        if(btnAtivo) btnAtivo.classList.add('active');
        const pane = document.getElementById(`pane-${tabId}`);
        if(pane) pane.style.display = 'block';

        if(tabId === 'lista') { paginaAtualEscrita = 1; window.carregarRedacoesEnviadasProf(); }
        if(tabId === 'recebidas') { window.carregarTodasRedacoesRecebidas(); }
        if(tabId === 'corrigidas') { window.carregarRedacoesCorrigidas(); }
        if(tabId === 'pendentes') { window.carregarAlunosPendentes(); }
        
        if(tabId !== 'criar') {
            idEditando = null;
            const btnPub = document.querySelector('.btn-publish');
            if(btnPub) btnPub.innerText = "PUBLICAR AGORA";
        } else {
            const hoje = new Date().toISOString().split('T')[0];
            const campoData = document.getElementById('prazo-escrita-prof');
            if(campoData) campoData.setAttribute('min', hoje);
        }
    };

  window.carregarAlunosPendentes = async () => {
        const container = document.getElementById('lista-pendentes-content');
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
                    semestreOriginal: data.semestre, // Captura o semestre exato do banco
                    nomeExibicao: (data.nomeCustomizado || data.nome || data.senha).toUpperCase() 
                });
            });
            const qPropostas = query(collection(db, "atividades_enviadas"), where("professorId", "==", userAtual.uid), where("tipo", "==", "escrita"));
            const snapPropostas = await getDocs(qPropostas);
            const propostasProf = [];
            snapPropostas.forEach(d => propostasProf.push({ id: d.id, ...d.data() }));
            window.renderizarInterfacePendentes(turmasProf, propostasProf);
        } catch (e) { container.innerHTML = '<p style="color:red; padding:20px;">Erro ao carregar.</p>'; }
    };

    window.renderizarInterfacePendentes = (turmas, propostas) => {
    const container = document.getElementById('lista-pendentes-content');
    container.innerHTML = `
        <div id="container-filtro-pendentes" style="display: flex; justify-content: flex-end; align-items: center; gap: 12px; margin-bottom: 15px; padding: 0 15px;">
            <label style="margin:0; font-size:10px; color:#94a3b8; font-weight:700;">TURMA:</label>
            <select id="filtro-pendentes-turma" class="input-premium" style="width:160px; margin:0; height:32px; font-size:11px; padding:0 10px;">
                <option value="todos" selected>TODAS AS TURMAS</option>
                ${turmas.map(t => `<option value="${t.senha}">${t.nomeExibicao}</option>`).join('')}
            </select>
            <label style="margin:0; font-size:10px; color:#94a3b8; font-weight:700;">ATIVIDADE:</label>
            <select id="filtro-pendentes-titulo" class="input-premium" style="width:200px; margin:0; height:32px; font-size:11px; padding:0 10px;">
                <option value="todos" selected>TODAS AS ATIVIDADES</option>
            </select>
        </div>
        <div id="lista-pendentes-dados"></div>`;

    const fTurma = document.getElementById('filtro-pendentes-turma');
    const fTitulo = document.getElementById('filtro-pendentes-titulo');

    const atualizarAtividadesPendentes = () => {
        const senha = fTurma.value;
        const filtradas = propostas.filter(p => {
            if (senha === "todos") return true;
            const turmaInfo = turmas.find(t => t.senha === senha);
            const semestreAlvo = turmaInfo ? turmaInfo.semestreOriginal : null;
            const matchSemestre = semestreAlvo && p.semestre && p.semestre.trim() === semestreAlvo.trim();
            const matchTurmaDireta = p.turma === senha || (p.turmasSelecionadas && p.turmasSelecionadas.includes(senha));
            return matchSemestre || matchTurmaDireta;
        });

        const titulosUnicos = [...new Set(filtradas.map(p => p.titulo))].sort();
        fTitulo.innerHTML = '<option value="todos" selected>TODAS AS ATIVIDADES</option>' + 
            titulosUnicos.map(t => `<option value="${t}">${t.toUpperCase()}</option>`).join('');
    };

    fTurma.onchange = () => {
        atualizarAtividadesPendentes();
        document.getElementById('lista-pendentes-dados').innerHTML = '<p style="padding:40px; color:#64748b; text-align:center; font-weight:700;">SELECIONE UMA ATIVIDADE PARA VER QUEM AINDA NÃO ENVIOU.</p>';
    };

    fTitulo.onchange = () => {
        if (fTitulo.value === "todos") {
            document.getElementById('lista-pendentes-dados').innerHTML = '<p style="padding:40px; color:#64748b; text-align:center; font-weight:700;">SELECIONE UMA ATIVIDADE ESPECÍFICA PARA LISTAR OS ALUNOS.</p>';
        } else {
            window.buscarAlunosQueFaltam(fTurma.value, fTitulo.value);
        }
    };

    atualizarAtividadesPendentes();
    document.getElementById('lista-pendentes-dados').innerHTML = '<p style="padding:40px; color:#64748b; text-align:center; font-weight:700;">SELECIONE UMA TURMA PARA VER QUEM AINDA NÃO ENVIOU.</p>';
};

window.buscarAlunosQueFaltam = async (senhaTurma, tituloAtv) => {
    const listaDados = document.getElementById('lista-pendentes-dados');
    if(!listaDados || tituloAtv === "todos") return;

    listaDados.innerHTML = `
        <div class="p4f-loader-wrapper">
            <div class="p4f-loader-ring"></div>
            <p class="p4f-loader-text-modern">Buscando pendências...</p>
        </div>`;

    try {
        const userAtual = window.authMethods.getAuth().currentUser;
        
        // 1. Buscar Prazo da Atividade
        const qP = query(collection(db, "atividades_enviadas"), where("professorId", "==", userAtual.uid), where("titulo", "==", tituloAtv));
        const snapP = await getDocs(qP);
        let dataPrazo = 'SEM PRAZO';
        if (!snapP.empty) {
            const pDoc = snapP.docs[0].data();
            if (pDoc.prazo) {
                const partes = pDoc.prazo.split('-');
                dataPrazo = `${partes[2]}/${partes[1]}/${partes[0]}`;
            }
        }
        window.prazoAtualPendentes = dataPrazo;

        // 2. Buscar Alunos
        let qAlunos;
        if (senhaTurma === "todos") {
            const qT = query(collection(db, "turmas"), where("professorResponsavelId", "==", userAtual.uid));
            const snapT = await getDocs(qT);
            const senhasTurmas = [];
            snapT.forEach(d => senhasTurmas.push(d.data().senha));
            if (senhasTurmas.length === 0) return;
            qAlunos = query(collection(db, "usuarios"), where("turma", "in", senhasTurmas));
        } else {
            qAlunos = query(collection(db, "usuarios"), where("turma", "==", senhaTurma));
        }

        const snapAlunos = await getDocs(qAlunos);
        let alunosTurma = [];
        snapAlunos.forEach(d => { alunosTurma.push({ uid: d.id, nome: d.data().nome }); });

        // 3. Buscar Entregas desta atividade específica
        const qEntregues = query(collection(db, "respostas_alunos"), where("professorResponsavelId", "==", userAtual.uid), where("tituloAtividade", "==", tituloAtv));
        const snapEntregues = await getDocs(qEntregues);
        const entregaramIds = new Set();
        snapEntregues.forEach(d => entregaramIds.add(d.data().alunoId));

        // 4. Filtrar quem não entregou
        pendentesCache = alunosTurma.filter(aluno => !entregaramIds.has(aluno.uid));

        pendentesCache.sort((a, b) => (a.nome || "").localeCompare(b.nome || ""));
        window.paginaAtualPendentes = 1;
        window.renderizarListaPendentesPaginada();
    } catch (e) { 
        console.error("Erro em Pendentes:", e);
        listaDados.innerHTML = '<p style="color:red; text-align:center; padding:20px;">Erro ao carregar lista.</p>';
    }
};

    window.renderizarListaPendentesPaginada = () => {
        const containerDados = document.getElementById('lista-pendentes-dados');
        if (!containerDados) return;

        if (pendentesCache.length === 0) {
            containerDados.innerHTML = '<p style="padding:40px; color:#10b981; text-align:center; font-weight:800;">TODA A TURMA JÁ FEZ! 🎉</p>';
            return;
        }

        const prazoLabel = window.prazoAtualPendentes || "---";
        const itensPorPaginaPendentes = 6;
        const totalPaginas = Math.ceil(pendentesCache.length / itensPorPaginaPendentes);
        const inicio = (window.paginaAtualPendentes - 1) * itensPorPaginaPendentes;
        const listaFinal = pendentesCache.slice(inicio, inicio + itensPorPaginaPendentes);

        let html = listaFinal.map(aluno => `
            <div class="card-premium" style="margin-bottom:8px; padding:0 15px; display:flex; align-items:center; justify-content:space-between; border-left:4px solid #ef4444; background:#fff; border-radius:8px; height: 55px; box-shadow: 0 2px 4px rgba(0,0,0,0.05); box-sizing: border-box;">
                <div style="display: flex; align-items: center; gap: 12px; flex: 1; overflow: hidden;">
                    <i class="fa-solid fa-face-frown" style="color:#ef4444; font-size: 18px; flex-shrink: 0;"></i>
                    <h4 style="margin: 0; color: #003058; font-size: 13px; font-weight: 800; text-transform: uppercase; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${aluno.nome || 'Sem Nome'}</h4>
                </div>
                <div style="display: flex; align-items: center; gap: 10px; flex-shrink: 0;">
                    <span style="font-size: 10px; color: #94a3b8; font-weight: 800; text-transform: uppercase;">PRAZO: ${prazoLabel}</span>
                    <span style="font-size: 10px; color: #ef4444; font-weight: 800; text-transform: uppercase; background:#fff1f1; padding:4px 10px; border-radius:6px;">NÃO FEZ AINDA</span>
                </div>
            </div>`).join('');

        if (totalPaginas > 1) {
            html += `<div style="display:flex; justify-content:center; align-items:center; gap:8px; margin-top:30px; margin-bottom: 20px;">`;
            for (let i = 1; i <= totalPaginas; i++) {
                const estaAtiva = i === window.paginaAtualPendentes;
                html += `
                    <button onclick="window.paginaAtualPendentes=${i}; window.renderizarListaPendentesPaginada()" style="
                        width: 40px; height: 40px; border-radius: 10px; border: 1px solid ${estaAtiva ? '#003058' : '#e2e8f0'}; background: ${estaAtiva ? '#003058' : 'white'}; color: ${estaAtiva ? 'white' : '#64748b'}; font-weight: 700; cursor: pointer; transition: all 0.2s; display: flex; align-items: center; justify-content: center;
                    ">${i}</button>`;
            }
            html += `</div>`;
        }
        containerDados.innerHTML = html;
    };

    window.handleImagePreview = (input) => {
    if (input.files && input.files[0]) {
        const file = input.files[0];
        const reader = new FileReader();

        reader.onload = (e) => {
            const img = new Image();
            img.src = e.target.result;

            img.onload = () => {
                const canvas = document.createElement('canvas');
                let width = img.width;
                let height = img.height;

                // Define o limite máximo de 800px para largura ou altura
                const MAX_WIDTH = 800;
                const MAX_HEIGHT = 800;

                if (width > height) {
                    if (width > MAX_WIDTH) {
                        height *= MAX_WIDTH / width;
                        width = MAX_WIDTH;
                    }
                } else {
                    if (height > MAX_HEIGHT) {
                        width *= MAX_HEIGHT / height;
                        height = MAX_HEIGHT;
                    }
                }

                canvas.width = width;
                canvas.height = height;

                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, width, height);

                // Converte para JPEG com qualidade de 0.7 (70%)
                const dataUrl = canvas.toDataURL('image/jpeg', 0.7);
                
                const preview = document.getElementById('preview-img-escrita');
                const container = document.getElementById('container-preview-img');
                
                if (preview && container) {
                    preview.src = dataUrl;
                    container.style.display = 'flex';
                }
            };
        };
        reader.readAsDataURL(file);
    }
};

    window.carregarRedacoesEnviadasProf = async () => {
    const container = document.getElementById('lista-propostas-content');
    container.innerHTML = `
        <div class="p4f-loader-wrapper">
            <div class="p4f-loader-ring"></div>
            <p class="p4f-loader-text-modern">Buscando propostas...</p>
        </div>
    `;
    
    try {
        const userAtual = window.authMethods.getAuth().currentUser;
        if (!userAtual) return;

        // FILTRO: Busca apenas propostas onde o professorId é igual ao ID do usuário logado
        const q = query(
            collection(db, "atividades_enviadas"), 
            where("tipo", "==", "escrita"),
            where("professorId", "==", userAtual.uid)
        );
        
        const snap = await getDocs(q);
        propostasCache = [];
        
        snap.forEach(d => {
            propostasCache.push({ id: d.id, ...d.data() });
        });

        // Ordenação manual (caso o índice composto do Firebase ainda não esteja pronto)
        propostasCache.sort((a, b) => (b.dataEnvio?.seconds || 0) - (a.dataEnvio?.seconds || 0));

        if (propostasCache.length === 0) {
            container.innerHTML = '<p style="padding:20px; color:#64748b;">Você ainda não criou nenhuma proposta.</p>';
            return;
        }

        window.renderizarListaPropostas();
    } catch (e) {
        console.error("Erro ao carregar propostas:", e);
        container.innerHTML = '<p style="color:red; padding:20px;">Erro ao carregar sua lista de propostas.</p>';
    }
};
    
    window.enviarRedacaoProfessor = async () => {
    const tInput = document.getElementById('titulo-escrita-prof');
    const aInput = document.querySelector('#pane-criar textarea');
    const pInput = document.getElementById('prazo-escrita-prof');
    const imgEl = document.getElementById('preview-img-escrita');
    const contImg = document.getElementById('container-preview-img');
    const btnAtivo = document.querySelector('#turma-pills-escrita .btn-turma-pill.active');
    
    const userAtual = window.authMethods.getAuth().currentUser;

    if (!userAtual) {
        window.mostrarAvisoErro("S Wood. Faça login novamente.");
        return;
    }

    const semestreNome = btnAtivo ? btnAtivo.getAttribute('data-nome') : null;
    const senhaTurma = btnAtivo ? btnAtivo.getAttribute('data-senha') : null;

    if (!tInput.value.trim()) {
        window.mostrarAvisoErro("A proposta precisa de um título!");
        return;
    }
    if (!aInput.value.trim()) {
        window.mostrarAvisoErro("O corpo do texto da proposta não pode estar vazio!");
        return;
    }
    if (!pInput.value) {
        window.mostrarAvisoErro("Você precisa definir um prazo de entrega!");
        return;
    }
    if (!semestreNome || !senhaTurma) {
        window.mostrarAvisoErro("Selecione uma turma válida!");
        return;
    }

   try {
        const btnPublicar = document.querySelector('.btn-publish');
        const originalText = btnPublicar.innerText;
        btnPublicar.disabled = true;
        btnPublicar.innerText = "ENVIANDO PROPOSTA...";
        btnPublicar.style.opacity = "0.7";
        btnPublicar.style.cursor = "not-allowed";

        let urlFinalImagem = "";
        
        // Usa as referências globais exatas que você criou no index.html
        const storage = window.storage;
        const { ref, getDownloadURL } = window.storageMethods;
        const { uploadString } = window.stMethods || {}; 

        if (contImg && contImg.style.display !== 'none' && imgEl.src) {
            if (imgEl.src.startsWith('data:image')) {
                // Criando a referência do arquivo no Storage
                const caminhoStorage = `propostas/${userAtual.uid}_${Date.now()}.jpg`;
                const storageRef = ref(storage, caminhoStorage);
                
                // Importação dinâmica do método de upload para garantir que não falhe
                const { uploadString: upStr } = await import("https://www.gstatic.com/firebasejs/10.7.1/firebase-storage.js");
                
                await upStr(storageRef, imgEl.src, 'data_url');
                urlFinalImagem = await getDownloadURL(storageRef);
            } else if (imgEl.src.startsWith('http')) {
                urlFinalImagem = imgEl.src;
            }
        }

        const dados = {
            tipo: "escrita",
            titulo: tInput.value.trim(),
            conteudo: aInput.value.trim(),
            prazo: pInput.value,
            semestre: semestreNome,
            turmasSelecionadas: [senhaTurma], 
            turma: senhaTurma, 
            imagemApoio: urlFinalImagem,
            dataEnvio: window.fsMethods.serverTimestamp(),
            professorId: userAtual.uid
        };

        if (idEditando) {
            await window.fsMethods.updateDoc(window.fsMethods.doc(window.db, "atividades_enviadas", idEditando), dados);
        } else {
            await window.fsMethods.addDoc(window.fsMethods.collection(window.db, "atividades_enviadas"), dados);
        }

        // Limpa a importação e o rascunho após sucesso
        localStorage.removeItem('p4f_import_escrita');
        localStorage.removeItem('p4f_rascunho_escrita');

        window.mostrarToastSucesso(idEditando ? "Proposta atualizada!" : "Publicado com sucesso!");
        
        if (tInput) tInput.value = ""; 
        if (aInput) aInput.value = ""; 
        if (pInput) pInput.value = "";
        idEditando = null;
        window.removerFotoEscrita();
        document.querySelector('.btn-publish').innerText = "PUBLICAR AGORA";
        window.removerFotoEscrita();
        
        await window.carregarRedacoesEnviadasProf();
        window.switchMainTabEscrita('lista');

    } catch (e) {
        console.error("Erro ao publicar:", e);
        window.mostrarAvisoErro("Erro ao salvar no banco de dados.");
    } finally {
        const btnPublicar = document.querySelector('.btn-publish');
        if (btnPublicar) {
            btnPublicar.disabled = false;
            btnPublicar.innerText = idEditando ? "ATUALIZAR PROPOSTA" : "PUBLICAR AGORA";
            btnPublicar.style.opacity = "1";
            btnPublicar.style.cursor = "pointer";
        }
    }
};

    window.renderizarListaPropostas = () => {
    const container = document.getElementById('lista-propostas-content');
    if (!container) return;

    if (propostasCache.length === 0) {
        container.innerHTML = '<p style="padding:40px; color:#64748b; text-align:center; font-weight:700;">Nenhuma proposta criada.</p>';
        return;
    }

    // Garante que o container de filtros exista
    if (!document.getElementById('container-filtro-enviadas')) {
        container.innerHTML = `
            <div id="container-filtro-enviadas" style="display: flex; justify-content: flex-end; align-items: center; gap: 12px; margin-bottom: 15px; padding: 0 15px;">
                <label style="margin:0; font-size:10px; color:#94a3b8; font-weight:700;">FILTRAR SEMESTRE:</label>
                <select id="filtro-enviadas-semestre" class="input-premium" style="width:220px; margin:0; height:32px; font-size:11px; padding:0 10px;" onchange="window.mudarPaginaProposta(1, true)">
                    <option value="todos">TODOS OS SEMESTRES</option>
                </select>
            </div>
            <div id="lista-enviadas-dados"></div>`;

        const fSemestre = document.getElementById('filtro-enviadas-semestre');
        const semestresUnicos = [...new Set(propostasCache.map(p => p.semestre || 'GERAL'))].sort();
        semestresUnicos.forEach(s => {
            const opt = document.createElement('option');
            opt.value = s;
            opt.innerText = s.toUpperCase();
            fSemestre.appendChild(opt);
        });
    }

    const fSemestre = document.getElementById('filtro-enviadas-semestre');
    const containerDados = document.getElementById('lista-enviadas-dados');

    // Filtra baseado no select
    const filtrados = propostasCache.filter(p => {
        return fSemestre.value === "todos" || (p.semestre || 'GERAL') === fSemestre.value;
    });

    // Configuração de 2 itens por página
    const limitePorPagina = 2;
    const totalPaginas = Math.ceil(filtrados.length / limitePorPagina);
    
    // Segurança para não exibir página inexistente após filtrar
    if (paginaAtualEscrita > totalPaginas && totalPaginas > 0) paginaAtualEscrita = totalPaginas;

    const inicio = (paginaAtualEscrita - 1) * limitePorPagina;
    const listaFinal = filtrados.slice(inicio, inicio + limitePorPagina);

    if (listaFinal.length === 0) {
        containerDados.innerHTML = '<p style="padding:40px; color:#64748b; text-align:center;">Nenhuma proposta encontrada para este filtro.</p>';
        return;
    }

    containerDados.innerHTML = listaFinal.map(p => {
        let dataPrazo = 'SEM PRAZO';
        if (p.prazo) {
            const partes = p.prazo.split('-');
            dataPrazo = `${partes[2]}/${partes[1]}/${partes[0]}`;
        }
        return `
            <div class="card-premium" style="margin-bottom:15px; padding:20px; display:flex; align-items:stretch; justify-content:space-between; border-left:6px solid #003058; background:#fff; border-radius:12px; box-shadow: 0 4px 10px rgba(0,0,0,0.08); min-height: 180px; box-sizing: border-box;">
                <div style="display: flex; flex-direction: column; flex: 1; overflow: hidden; padding-right: 20px;">
                    <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 12px; flex-wrap: wrap;">
                        <span style="font-size: 11px; color: #fff; background: #003058; padding: 5px 12px; border-radius: 6px; font-weight: 800; text-transform: uppercase;">PROPOSTA: ${(p.titulo || 'SEM TÍTULO').toUpperCase()}</span>
                        <span style="font-size: 10px; color: #64748b; font-weight: 800; text-transform: uppercase; background: #f1f5f9; padding: 4px 10px; border-radius: 6px;">${(p.semestre || 'GERAL')}</span>
                    </div>
                    
                    <div style="font-size: 14px; color: #475569; line-height: 1.6; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; margin-bottom: 15px;">
                        ${(p.conteudo || '').substring(0, 250)}
                    </div>

                    <div style="margin-top: auto; display: flex; align-items: center; gap: 15px; padding-top: 10px;">
                        <span style="font-size: 11px; color: #e67e22; font-weight: 800; text-transform: uppercase; background: #fff7ed; padding: 6px 12px; border-radius: 8px; border: 1px solid #ffedd5;">PRAZO: ${dataPrazo}</span>
                        <div style="display: flex; gap: 4px; margin-left: auto;">
                            <button onclick="window.prepararEdicaoEscrita('${p.id}')" style="background: #f1f5f9; color: #003058; border: none; width: 38px; height: 38px; border-radius: 10px; cursor: pointer;"><i class="fa-solid fa-pen"></i></button>
                            <button onclick="window.excluirRedacaoProf('${p.id}')" style="background: #fff1f1; color: #ef4444; border: none; width: 38px; height: 38px; border-radius: 10px; cursor: pointer;"><i class="fa-solid fa-trash"></i></button>
                        </div>
                    </div>
                </div>

                ${p.imagemApoio ? `
                <div style="flex: 0 0 300px; width: 300px; height: 160px; margin-left: 10px; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; align-self: center;">
                    <img src="${p.imagemApoio}" style="width: 100%; height: 100%; object-fit: cover;">
                </div>` : `
                <div style="flex: 0 0 300px; width: 300px; height: 160px; margin-left: 10px; border-radius: 12px; background: #f8fafc; border: 1px dashed #cbd5e1; display: flex; align-items: center; justify-content: center; color: #94a3b8; align-self: center;">
                    <i class="fa-solid fa-image" style="font-size: 20px;"></i>
                </div>`}
            </div>`;
    }).join('');

    // RENDERIZAÇÃO DA PAGINAÇÃO
    let htmlPaginacao = '';
    if (totalPaginas > 1) {
        htmlPaginacao = `<div class="paginacao-simples" style="margin-top:20px; display:flex; justify-content:center; gap:8px;">`;
        for (let i = 1; i <= totalPaginas; i++) {
            const ativa = (i === paginaAtualEscrita);
            htmlPaginacao += `
                <button onclick="window.mudarPaginaProposta(${i})" 
                        style="padding: 8px 16px; border-radius: 8px; border: 1px solid ${ativa ? '#003058' : '#e2e8f0'}; 
                        background: ${ativa ? '#003058' : 'white'}; color: ${ativa ? 'white' : '#64748b'}; 
                        font-weight: 700; cursor: pointer; transition: 0.2s;">
                    ${i}
                </button>`;
        }
        htmlPaginacao += `</div>`;
    }
    
    containerDados.innerHTML += htmlPaginacao;
};

// FUNÇÃO AUXILIAR DE NAVEGAÇÃO
window.mudarPaginaProposta = (num, reset = false) => {
    if (reset) paginaAtualEscrita = 1;
    else paginaAtualEscrita = num;
    window.renderizarListaPropostas();
};

    window.prepararEdicaoEscrita = (id) => {
        const p = propostasCache.find(item => item.id === id);
        if (!p) return;

        idEditando = id;
        window.switchMainTabEscrita('criar');
        
        document.getElementById('titulo-escrita-prof').value = (p.titulo || "").substring(0, 100);
        document.querySelector('#pane-criar textarea').value = p.conteudo || "";
        document.getElementById('prazo-escrita-prof').value = p.prazo || "";
        const hojeEdicao = new Date().toISOString().split('T')[0];
        document.getElementById('prazo-escrita-prof').setAttribute('min', hojeEdicao);
        
        document.querySelectorAll('.btn-turma-pill').forEach(btn => {
            btn.classList.remove('active');
            if (btn.dataset.nome === p.semestre || btn.dataset.nome === p.turma) {
                btn.classList.add('active');
            }
        });

        if (p.imagemApoio) {
            const preview = document.getElementById('preview-img-escrita');
            preview.src = p.imagemApoio;
            document.getElementById('container-preview-img').style.display = 'flex';
        } else {
            document.getElementById('container-preview-img').style.display = 'none';
        }

        document.querySelector('.btn-publish').innerText = "ATUALIZAR PROPOSTA";
    };

    window.mudarPaginaEscrita = (dir) => { paginaAtualEscrita += dir; window.renderizarListaPropostas(); };

    window.excluirRedacaoProf = (id) => {
    window.confirmarExclusaoModal(async () => {
        try {
            const { doc, deleteDoc } = window.fsMethods;
            await deleteDoc(doc(window.db, "atividades_enviadas", id));
            window.mostrarToastSucesso("Proposta excluída!");
            window.carregarRedacoesEnviadasProf();
        } catch (e) {
            alert("Erro ao excluir.");
        }
    });
};

window.removerFotoEscrita = () => {
    const preview = document.getElementById('preview-img-escrita');
    const container = document.getElementById('container-preview-img');
    const input = document.getElementById('file-escrita-img');
    
    preview.src = "";
    container.style.display = 'none';
    if(input) input.value = ""; 
};

window.triggerClickInputFile = () => {
    const input = document.getElementById('file-escrita-img');
    if (input) {
        input.click();
    } else {
        console.error("Elemento file-escrita-img não encontrado no DOM.");
    }
};
    setTimeout(async () => {
        const div = document.getElementById('turma-pills-escrita');
        if (!div) return;
        
        try {
            const auth = window.authMethods.getAuth();
            const userAtual = auth.currentUser;
            if (!userAtual) return;

            const q = query(collection(db, "turmas"), where("professorResponsavelId", "==", userAtual.uid));
            const snap = await getDocs(q);
            const mapaUnico = new Map();

            snap.forEach(d => {
                const data = d.data();
                if (data.semestre && data.senha) {
                    mapaUnico.set(data.semestre.trim(), data.senha);
                }
            });

            const turmasLimpas = Array.from(mapaUnico, ([semestre, senha]) => ({ semestre, senha }));
            turmasLimpas.sort((a, b) => {
                const getVal = (s) => s.toLowerCase().includes('inter') ? 99 : (parseInt(s.replace(/\D/g,'')) || 0);
                return getVal(a.semestre) - getVal(b.semestre);
            });

            div.innerHTML = '';
            
            const importData = localStorage.getItem('p4f_import_escrita');
            let dataImportada = null;
            if (importData) {
                try { dataImportada = JSON.parse(importData); } catch(e) { localStorage.removeItem('p4f_import_escrita'); }
            }

            const origemBanco = dataImportada && dataImportada.origem === 'banco_atividades';

            turmasLimpas.forEach(t => {
                const btn = document.createElement('button');
                btn.className = 'btn-turma-pill';
                btn.innerText = t.semestre.toUpperCase();
                btn.dataset.nome = t.semestre;
                btn.dataset.senha = t.senha;

                if (origemBanco) {
                    btn.style.pointerEvents = 'none'; 
                    btn.style.cursor = 'default';
                    if (t.semestre === dataImportada.semestre) {
                        btn.classList.add('active');
                        btn.style.opacity = '1';
                    } else {
                        btn.style.opacity = '0.3';
                    }
                } else {
                    btn.style.pointerEvents = 'auto';
                    btn.style.cursor = 'pointer';
                    btn.style.opacity = '1';
                    btn.onclick = function () {
                        div.querySelectorAll('.btn-turma-pill').forEach(b => b.classList.remove('active'));
                        this.classList.add('active');
                    };
                }
                div.appendChild(btn);
            });

            if (!origemBanco && div.firstChild) div.firstChild.classList.add('active');

            const tInput = document.getElementById('titulo-escrita-prof');
            const aInput = document.querySelector('#pane-criar textarea'); 
            const pInput = document.getElementById('prazo-escrita-prof');
            const btnCam = document.querySelector('.btn-photo');
            const btnPub = document.querySelector('.btn-publish');

            const textTrocar = document.getElementById('texto-trocar-foto');
            const btnRemoverImg = document.getElementById('btn-remover-foto-escrita');
            const imgEl = document.getElementById('preview-img-escrita');
            const contImg = document.getElementById('container-preview-img');

           // Função interna para salvar rascunho
            const salvarRascunhoEscrita = () => {
                if (origemBanco || idEditando) return;
                const rascunho = {
                    titulo: tInput.value,
                    conteudo: aInput.value,
                    prazo: pInput.value
                };
                localStorage.setItem('p4f_rascunho_escrita', JSON.stringify(rascunho));
            };

            if (origemBanco) {
                if (tInput) { tInput.value = dataImportada.titulo || ""; tInput.readOnly = true; tInput.style.background = "#f1f5f9"; }
                if (aInput) { aInput.value = dataImportada.conteudo || ""; aInput.readOnly = true; aInput.style.background = "#f1f5f9"; }
                if (pInput) { pInput.readOnly = false; pInput.style.background = "#fff"; }
                if (btnCam) btnCam.style.display = 'none';
                if (btnPub) btnPub.innerText = "ENVIAR PROPOSTA DO BANCO";

                if (dataImportada.imagemApoio && imgEl && contImg) {
                    imgEl.src = dataImportada.imagemApoio;
                    imgEl.onclick = null;
                    imgEl.style.cursor = 'default';
                    contImg.style.display = 'flex';
                    if (btnRemoverImg) btnRemoverImg.style.display = 'none';
                    if (textTrocar) textTrocar.style.display = 'none';
                }
            } else if (!idEditando) {
                if (tInput) { 
                    tInput.readOnly = false; tInput.style.background = "#f8fafc";
                    tInput.addEventListener('input', salvarRascunhoEscrita);
                }
                if (aInput) { 
                    aInput.readOnly = false; aInput.style.background = "#f8fafc";
                    aInput.addEventListener('input', salvarRascunhoEscrita);
                }
                if (pInput) { 
                    pInput.readOnly = false; pInput.style.background = "#f8fafc";
                    pInput.addEventListener('input', salvarRascunhoEscrita);
                }
                if (btnCam) btnCam.style.display = 'flex';
                if (btnPub) btnPub.innerText = "PUBLICAR AGORA";
                
                // Tenta recuperar rascunho se não for importação
                if (!importData) {
                    const salvo = localStorage.getItem('p4f_rascunho_escrita');
                    if (salvo) {
                        const d = JSON.parse(salvo);
                        if (tInput) tInput.value = d.titulo || "";
                        if (aInput) aInput.value = d.conteudo || "";
                        if (pInput) pInput.value = d.prazo || "";
                    } else {
                        if (tInput) tInput.value = "";
                        if (aInput) aInput.value = "";
                        if (pInput) pInput.value = "";
                    }
                    if (contImg) contImg.style.display = 'none';
                    if (imgEl) imgEl.src = "";
                }

                if (imgEl) { 
                    imgEl.onclick = () => window.triggerClickInputFile(); 
                    imgEl.style.cursor = 'pointer';
                }
                if (btnRemoverImg) btnRemoverImg.style.display = 'flex';
                if (textTrocar) textTrocar.style.display = 'block';
            }

        } catch (erro) {
            console.error("Erro ao carregar semestres:", erro);
        }
    }, 800);
    window.carregarTodasRedacoesRecebidas = async () => {
    const grid = document.getElementById('grid-turmas-escrita');
    if (!grid) return;
    
    grid.innerHTML = `
        <div class="p4f-loader-wrapper">
            <div class="p4f-loader-ring"></div>
            <p class="p4f-loader-text-modern">Buscando redações...</p>
        </div>
    `;
    
    try {
        const userAtual = window.authMethods.getAuth().currentUser;
        if (!userAtual) {
            grid.innerHTML = '<p style="padding:20px; color:red;">Usuário não autenticado.</p>';
            return;
        }

        // Busca as redações pendentes do professor
        const q = query(
            collection(db, "respostas_alunos"), 
            where("professorResponsavelId", "==", userAtual.uid),
            where("status", "==", "pendente")
        );
        
        const snap = await getDocs(q);
        
        // Busca os nomes das turmas para mapeamento
        const qTurmas = query(collection(db, "turmas"), where("professorResponsavelId", "==", userAtual.uid));
        const snapTurmas = await getDocs(qTurmas);
        const mapaTurmas = {};
        snapTurmas.forEach(tDoc => {
            const tData = tDoc.data();
            mapaTurmas[tData.senha] = tData.nomeCustomizado || tData.nome || tData.senha;
        });
        
        recebidasCache = [];
        snap.forEach(d => {
            const data = d.data();
            const codTurma = data.turma || data.turmaId;
            recebidasCache.push({ 
                id: d.id, 
                ...data, 
                nomeTurmaReal: mapaTurmas[codTurma] || codTurma || "Sem Turma",
                texto: data.texto || data.resposta || "" 
            });
        });

        // Ordenar por data (mais recentes primeiro) localmente para evitar erro de índice composto
        recebidasCache.sort((a, b) => {
            const dateA = a.timestamp?.toDate ? a.timestamp.toDate() : 0;
            const dateB = b.timestamp?.toDate ? b.timestamp.toDate() : 0;
            return dateB - dateA;
        });

        if (recebidasCache.length === 0) {
            grid.innerHTML = '<p style="padding:20px; color:#64748b;">Nenhuma redação aguardando correção no momento.</p>';
            return;
        }

        paginaAtualRecebidas = 1;
        window.renderizarListaRecebidas();
        
    } catch(e) {
        console.error("Erro detalhado:", e);
        grid.innerHTML = `
            <div style="padding:20px; color:#ef4444;">
                <p><strong>Erro ao carregar lista:</strong></p>
                <p style="font-size:12px;">${e.message}</p>
                <button onclick="window.carregarTodasRedacoesRecebidas()" style="margin-top:10px; padding:8px 15px; cursor:pointer;">Tentar Novamente</button>
            </div>`;
    }
};

window.renderizarListaRecebidasInterna = (nomeTurma) => {
    const container = document.getElementById('grid-turmas-escrita');
    const itensPorPaginaAlunos = 6;
    const totalPaginas = Math.ceil(recebidasCache.length / itensPorPaginaAlunos);
    const inicio = (paginaAtualRecebidas - 1) * itensPorPaginaAlunos;
    const itensPagina = recebidasCache.slice(inicio, inicio + itensPorPaginaAlunos);

    let htmlCabecalho = `
        <div style="width:100%; margin-bottom:15px;">
            <button onclick="window.carregarTodasRedacoesRecebidas()" style="background:#f1f5f9; border:none; padding:8px 15px; border-radius:8px; cursor:pointer; font-weight:700; color:#003058;">
                <i class="fa-solid fa-chevron-left"></i> VOLTAR PARA TURMAS
            </button>
            <h2 style="margin:15px 0; font-size:18px; color:#003058;">Redações da turma: ${nomeTurma}</h2>
        </div>`;

    let htmlLista = '';
    itensPagina.forEach(red => {
        const textoSeguro = (red.texto || '').replace(/`/g, "'").replace(/\$/g, "\\$");
        const dataEx = red.timestamp?.toDate ? red.timestamp.toDate().toLocaleDateString('pt-BR') : '---';
        
        htmlLista += `
            <div class="card-premium" style="margin-bottom: 10px; padding: 15px; display: flex; justify-content: space-between; align-items: center; border-left: 4px solid #003058;">
                <div style="flex:1;">
                    <strong style="color:#003058;">${red.alunoNome || 'Estudante'}</strong>
                    <div style="font-size:11px; color:#64748b;">Tarefa: ${red.tituloAtividade || 'Sem título'} | Enviado: ${dataEx}</div>
                </div>
                <button onclick="window.abrirModalTexto('${red.id}', '${red.alunoNome || ''}', '${red.tituloAtividade || ''}', '${dataEx}', '${textoSeguro}')" 
                        style="background: #003058; color: white; border: none; padding: 8px 15px; border-radius: 6px; cursor: pointer; font-weight: 700;">
                    AVALIAR
                </button>
            </div>`;
    });

    if (totalPaginas > 1) {
      html += `<div style="display:flex; justify-content:center; align-items:center; gap:8px; margin-top:30px; margin-bottom: 20px;">`;
      
      for (let i = 1; i <= totalPaginas; i++) {
        const estaAtiva = i === paginaAtualCorrigidas;
        html += `
          <button onclick="window.paginaAtualCorrigidas=${i}; window.renderizarListaCorrigidas()" style="
            width: 40px; 
            height: 40px; 
            border-radius: 10px; 
            border: 1px solid ${estaAtiva ? '#003058' : '#e2e8f0'}; 
            background: ${estaAtiva ? '#003058' : 'white'}; 
            color: ${estaAtiva ? 'white' : '#64748b'}; 
            font-weight: 700; 
            cursor: pointer;
            transition: all 0.2s;
            display: flex;
            align-items: center;
            justify-content: center;
          ">${i}</button>`;
      }
      
      html += `</div>`;
    }
    container.innerHTML = html;
};

window.mudarPaginaRecebidasInterna = (dir, nomeTurma) => {
    paginaAtualRecebidas += dir;
    window.renderizarListaRecebidasInterna(nomeTurma);
};

window.carregarTodasRedacoesRecebidas = async () => {
    const grid = document.getElementById('grid-turmas-escrita');
    if (!grid) return;
    
    grid.innerHTML = `
        <div class="p4f-loader-wrapper">
            <div class="p4f-loader-ring"></div>
            <p class="p4f-loader-text-modern">Buscando redações...</p>
        </div>
    `;
    
    try {
        const userAtual = window.authMethods.getAuth().currentUser;
        if (!userAtual) return;

        const q = query(
            collection(db, "respostas_alunos"), 
            where("professorResponsavelId", "==", userAtual.uid),
            where("status", "==", "pendente")
        );
        const snap = await getDocs(q);
        
        const qTurmas = query(collection(db, "turmas"), where("professorResponsavelId", "==", userAtual.uid));
        const snapTurmas = await getDocs(qTurmas);
        const mapaTurmas = {};
        snapTurmas.forEach(tDoc => {
            const tData = tDoc.data();
            mapaTurmas[tData.senha] = tData.nomeCustomizado || tData.nome || tData.senha;
        });
        
        recebidasCache = [];
        snap.forEach(d => {
            const data = d.data();
            const codTurma = data.turma || data.turmaId;
            recebidasCache.push({ 
                id: d.id, 
                ...data, 
                nomeTurmaExibicao: (mapaTurmas[codTurma] || codTurma || "SEM TURMA").toUpperCase(),
                texto: data.texto || data.resposta || "" 
            });
        });

        recebidasCache.sort((a, b) => (b.timestamp?.seconds || 0) - (a.timestamp?.seconds || 0));

        if (recebidasCache.length === 0) {
            grid.innerHTML = '<p style="padding:40px; color:#64748b; text-align:center; font-weight:700;">Nenhuma redação. Aguardando os alunos enviarem!</p>';
            return;
        }

        paginaAtualRecebidas = 1;
        window.renderizarListaRecebidas();
        
    } catch(e) {
        console.error("Erro ao carregar recebidas:", e);
        grid.innerHTML = '<p style="padding:20px; color:red; text-align:center;">Erro ao carregar dados.</p>';
    }
};

window.renderizarListaRecebidas = () => {
    const grid = document.getElementById('grid-turmas-escrita');
    if (!grid) return;

    if (!document.getElementById('container-filtro-recebidas')) {
        grid.innerHTML = `
            <div id="container-filtro-recebidas" style="display: flex; justify-content: flex-end; align-items: center; gap: 12px; margin-bottom: 15px; padding: 0 15px;">
                <label style="margin:0; font-size:10px; color:#94a3b8; font-weight:700;">TURMA:</label>
                <select id="filtro-recebidas-turma" class="input-premium" style="width:160px; margin:0; height:32px; font-size:11px; padding:0 10px;" onchange="paginaAtualRecebidas=1; window.renderizarListaRecebidas()">
                    <option value="todos">TODAS AS TURMAS</option>
                </select>
                <label style="margin:0; font-size:10px; color:#94a3b8; font-weight:700;">ATIVIDADE:</label>
                <select id="filtro-recebidas-titulo" class="input-premium" style="width:200px; margin:0; height:32px; font-size:11px; padding:0 10px;" onchange="paginaAtualRecebidas=1; window.renderizarListaRecebidas()">
                    <option value="todos">TODAS AS ATIVIDADES</option>
                </select>
            </div>
            <div id="lista-recebidas-dados"></div>`;

        const fTurma = document.getElementById('filtro-recebidas-turma');
        const fTitulo = document.getElementById('filtro-recebidas-titulo');

        const turmasUnicas = [...new Set(recebidasCache.map(r => r.nomeTurmaExibicao))].sort();
        turmasUnicas.forEach(t => {
            const opt = document.createElement('option');
            opt.value = t;
            opt.innerText = t;
            fTurma.appendChild(opt);
        });

        window.atualizarFiltroAtividadesDependente = () => {
            const turmaSel = fTurma.value;
            const tituloAnterior = fTitulo.value;
            const atividadesFiltradas = recebidasCache
                .filter(r => turmaSel === "todos" || r.nomeTurmaExibicao === turmaSel)
                .map(r => r.tituloAtividade)
                .filter(Boolean);

            const titulosUnicos = [...new Set(atividadesFiltradas)].sort();
            fTitulo.innerHTML = '<option value="todos">TODAS AS ATIVIDADES</option>';
            titulosUnicos.forEach(t => {
                const opt = document.createElement('option');
                opt.value = t;
                opt.innerText = t.toUpperCase();
                if(t === tituloAnterior) opt.selected = true;
                fTitulo.appendChild(opt);
            });
        };
        fTurma.addEventListener('change', window.atualizarFiltroAtividadesDependente);
        window.atualizarFiltroAtividadesDependente();
    }

    const fTurma = document.getElementById('filtro-recebidas-turma');
    const fTitulo = document.getElementById('filtro-recebidas-titulo');
    const containerDados = document.getElementById('lista-recebidas-dados');

    const filtrados = recebidasCache.filter(r => {
        const matchTurma = fTurma.value === "todos" || r.nomeTurmaExibicao === fTurma.value;
        const matchTitulo = fTitulo.value === "todos" || r.tituloAtividade === fTitulo.value;
        return matchTurma && matchTitulo;
    });

    const totalPaginas = Math.ceil(filtrados.length / 6);
    
    // Sincroniza a variável local com a global para os botões funcionarem
    if (window.paginaAtualRecebidas === undefined) window.paginaAtualRecebidas = 1;
    if (window.paginaAtualRecebidas > totalPaginas && totalPaginas > 0) window.paginaAtualRecebidas = totalPaginas;
    
    const inicio = (window.paginaAtualRecebidas - 1) * 6;
    const listaFinal = filtrados.slice(inicio, inicio + 6);

    if (listaFinal.length === 0) {
        containerDados.innerHTML = '<p style="padding:40px; color:#64748b; text-align:center; font-weight:700;">Nenhuma redação encontrada para os filtros selecionados.</p>';
        return;
    }

    if (!window.cacheRedacoes) window.cacheRedacoes = {};

    let htmlCards = listaFinal.map(data => {
        let dF = "---";
        if (data.timestamp) {
            const dt = data.timestamp.toDate ? data.timestamp.toDate() : new Date(data.timestamp);
            dF = dt.toLocaleDateString('pt-BR') + " " + dt.toLocaleTimeString('pt-BR', {hour:'2-digit', minute:'2-digit'});
        }

        window.cacheRedacoes[data.id] = {
            aluno: data.alunoNome || 'Estudante',
            titulo: (data.tituloAtividade || 'SEM TÍTULO').toUpperCase(),
            data: dF,
            texto: (data.texto || '').replace(/`/g, "'"),
            semestre: data.semestre || "1"
        };

        return `
            <div class="card-premium" style="margin-bottom:12px; padding:0 15px; display:flex; align-items:center; height: 55px; border-left: 5px solid #003058; background: #fff; border-radius: 8px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1);">
                <div style="flex: 2.5; display: flex; align-items: center; gap: 15px; overflow: hidden;">
                    <span style="font-size: 11px; color: #003058; font-weight: 900; white-space: nowrap; text-transform: uppercase;">${data.nomeTurmaExibicao}</span>
                    <h3 style="margin:0; color:#003058; font-size:13px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; text-transform: uppercase; font-weight: 800;">${data.alunoNome || 'Estudante'}</h3>
                </div>
                <div style="flex: 2; text-align: center; overflow: hidden;">
                    <span style="font-size: 11px; color: #64748b; font-weight: 700; text-transform: uppercase; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; display: block;">
                        ${(data.tituloAtividade || 'Sem Título').toUpperCase()}
                    </span>
                </div>
                <div style="flex: 2; display: flex; justify-content: flex-end; align-items: center; gap: 15px;">
                    <span style="font-size: 11px; color: #94a3b8; font-weight: 700; white-space: nowrap;">${dF}</span>
                    <button onclick="const d = window.cacheRedacoes['${data.id}']; window.abrirModalTexto('${data.id}', d.aluno, d.titulo, d.data, d.texto)" 
                        style="background:#003058; color:white; border:none; border-radius:8px; padding:8px 18px; cursor:pointer; font-size:10px; font-weight:800; text-transform: uppercase;">
                        AVALIAR
                    </button>
                </div>
            </div>`;
    }).join('');

    if (totalPaginas > 1) {
        htmlCards += `<div class="paginacao-simples" style="margin-top:20px; display:flex; justify-content:center; gap:8px;">`;
        for (let i = 1; i <= totalPaginas; i++) {
            const ativa = (i === window.paginaAtualRecebidas);
            htmlCards += `
                <button onclick="window.paginaAtualRecebidas=${i}; window.renderizarListaRecebidas()" 
                        style="padding: 8px 16px; border-radius: 8px; border: 1px solid ${ativa ? '#003058' : '#e2e8f0'}; 
                        background: ${ativa ? '#003058' : 'white'}; color: ${ativa ? 'white' : '#64748b'}; 
                        font-weight: 700; cursor: pointer; transition: 0.2s;">
                    ${i}
                </button>`;
        }
        htmlCards += `</div>`;
    }
    containerDados.innerHTML = htmlCards;
};

window.mudarPaginaRecebidas = (dir) => {
    paginaAtualRecebidas += dir;
    window.renderizarListaRecebidas();
};

   window.abrirModalTexto = (id, alunoNome, tituloAtividade, dataEnvio, texto) => {
    let modal = document.getElementById('modal-redacao-texto');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'modal-redacao-texto';
        document.body.appendChild(modal);
    }

    modal.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.7);backdrop-filter:blur(5px);display:flex;justify-content:center;align-items:center;z-index:100000;';
    modal.style.display = 'flex';

    const tabelaLinhas = { 
        "1": 8, "2": 9, "3": 11, "4": 13, "5": 15, "6": 17, "7": 20, "intermediario": 25 
    };
    
    const dadosExtras = window.cacheRedacoes[id] || {};
    const semestreBruto = (dadosExtras.semestre || "1").toString().toLowerCase();
    
    let semestreLimpo = "";
    let semestreDisplay = "";

    if (semestreBruto.includes('inter')) {
        semestreLimpo = "intermediario";
        semestreDisplay = "INTERMEDIÁRIO";
    } else {
        semestreLimpo = semestreBruto.replace(/\D/g, "");
        semestreDisplay = semestreLimpo + "º SEMESTRE";
    }

    const minLinhas = tabelaLinhas[semestreLimpo] || "--";

    modal.onclick = (e) => { if (e.target === modal) modal.style.display = 'none'; };

    modal.innerHTML = `
        <div onclick="event.stopPropagation()" style="background:#f8fafc; border-radius:16px; width:95%; max-width:850px; max-height:95vh; overflow-y:auto; padding:25px; position:relative; box-shadow:0 25px 50px -12px rgba(0,0,0,0.25); animation: slideUp 0.3s ease;">
            <button onclick="this.closest('#modal-redacao-texto').style.display='none'" style="position:absolute; top:15px; right:15px; background:#e2e8f0; border:none; width:35px; height:35px; border-radius:50%; cursor:pointer; color:#003058; font-weight:bold; z-index:10;">✕</button>
            
            <div style="margin-bottom:20px; border-left: 5px solid #003058; padding-left: 15px;">
                <h2 style="color:#003058; margin:0; font-size:22px; font-weight:900;">${alunoNome}</h2>
                <div style="display: flex; gap: 10px; align-items: center; margin-top: 5px;">
                    <span style="background: #003058; color: white; font-size: 10px; padding: 4px 12px; border-radius: 20px; font-weight: 800; text-transform: uppercase;">SEMESTRE: ${semestreDisplay}</span>
                    <span style="background: #e2e8f0; color: #003058; font-size: 10px; padding: 4px 12px; border-radius: 20px; font-weight: 800; text-transform: uppercase;">MÍNIMO: ${minLinhas} LINHAS</span>
                </div>
                <p style="color:#64748b; margin:8px 0 0 0; font-size:11px; font-weight:600; text-transform: uppercase;">${tituloAtividade} • ENVIADO EM: ${dataEnvio}</p>
            </div>

            <div class="folha-caderno-view">
                <div class="linha-pautada-view">
                    <div class="margem-numerica-view">
                        ${Array.from({ length: 25 }, (_, i) => `<div style="height: 30px; display:flex; align-items:center; justify-content:center;">${(i + 1)}</div>`).join('')}
                    </div>
                    <div class="margem-vermelha-view"></div>
                    <div id="texto-para-copiar" class="texto-aluno-display">${texto}</div>
                </div>
            </div>

            <div style="display:flex; gap:10px; margin-top:20px;">
                <button onclick="window.copiarTextoRedacao()" style="flex:1; background:#fff; color:#003058; border:1px solid #003058; padding:15px; border-radius:12px; cursor:pointer; font-weight:700; font-size:13px; text-transform:uppercase;"><i class="fa-regular fa-copy"></i> COPIAR TEXTO</button>
                <button onclick="window.abrirPopUpEscritaFeedback('${id}')" style="flex:2; background:#003058; color:white; border:none; padding:15px; border-radius:12px; cursor:pointer; font-weight:700; font-size:13px; text-transform:uppercase;">Escrever Feedback</button>
            </div>
        </div>`;
};

window.copiarTextoRedacao = () => {
    const elementoTexto = document.getElementById('texto-para-copiar');
    const modal = document.getElementById('modal-redacao-texto');
    if (!modal || !elementoTexto) return;

    const textoAluno = elementoTexto.innerText;
    const nomeCompleto = modal.querySelector('h2').innerText;
    const primeiroNomeBruto = nomeCompleto.split(' ')[0].toLowerCase();
    const alunoNome = primeiroNomeBruto.charAt(0).toUpperCase() + primeiroNomeBruto.slice(1);
    
    const pInfo = modal.querySelector('p');
    const infoAtividade = pInfo ? pInfo.innerText.split('•')[0].trim() : "Não informado";
    
    const spanMinimo = Array.from(modal.querySelectorAll('span')).find(s => s.innerText.includes('MÍNIMO:'));
    const minLinhasExigidas = spanMinimo ? spanMinimo.innerText.replace(/\D/g, "") : "8";

    // --- CÁLCULO DE LINHAS REAIS (VISUAIS) ---
    // Criamos um clone invisível para medir a altura real que o texto ocupa com as quebras
    const duble = document.createElement('div');
    const estilos = window.getComputedStyle(elementoTexto);
    duble.style.cssText = `
        position: absolute; visibility: hidden; pointer-events: none;
        width: ${elementoTexto.clientWidth}px;
        font-family: ${estilos.fontFamily};
        font-size: ${estilos.fontSize};
        line-height: ${estilos.lineHeight};
        white-space: pre-wrap;
        word-wrap: break-word;
    `;
    duble.innerText = textoAluno;
    document.body.appendChild(duble);
    
    // Altura total dividida pela altura de uma linha (30px no seu CSS)
    const alturaLinha = 30; 
    const totalLinhasEscritas = Math.ceil(duble.offsetHeight / alturaLinha);
    document.body.removeChild(duble);

    const promptCompleto = `Papel: Professor de idiomas experiente e empático.

Diretrizes de Execução:
1. Identificação: Identifique o idioma do texto enviado e responda como especialista.
2. Tom de Voz: Educado, acolhedor e simples. A explicação deve ser clara e fácil de entender para alunos iniciantes.

3. Restrições Estritas:
- NÃO inicie o texto com a palavra "Feedback".
- O texto deve começar obrigatoriamente com "Olá, ${alunoNome}!".
- O nome do aluno NÃO pode estar em letras maiúsculas. Use apenas a forma normal do nome.
- Após essa saudação, deve haver uma linha em branco antes de começar o restante do comentário.
- Após cada título, deve haver uma linha em branco antes do conteúdo.
- Na seção de correções, deve haver uma linha em branco entre cada item da lista.
- NÃO use ícones, emojis ou figurinhas.
- NÃO use os caracteres # ou | no corpo do texto.
- NÃO utilize linguagem técnica ou termos acadêmicos.
- Prefira explicações simples, curtas e naturais.
- Use apenas texto puro e direto para as explicações.

4. Regras de Formatação:
- Todos os títulos das seções devem estar em negrito.
- As frases corretas nas correções devem aparecer já em negrito.
- NÃO use ** dentro das frases para marcar correções; a frase correta inteira já deve estar em negrito.

5. Formato:
Coloque todo o conteúdo EXCLUSIVAMENTE dentro de um único bloco de código Markdown.

Estrutura do Output:

Olá, ${alunoNome}!

(Elogio inicial destacando algo positivo no texto)

**CORREÇÕES E SUGESTÕES:**

(Lista numerada onde cada item aponta o erro e mostra a forma correta. Cada item deve ser separado por uma linha em branco. Exemplo: Em "frase com erro", o correto seria **frase correta**, pois...)

**OBSERVAÇÃO SOBRE A ATIVIDADE:**

(Explique de forma clara se o texto cumpriu ou não o mínimo de linhas solicitado e por quê. Caso não tenha atingido o mínimo, destaque a importância de desenvolver mais ideias.)

**DICA:**

(Instrução curta e motivadora para a próxima atividade)

Dados para Processar:
Aluno: ${alunoNome}
Texto do Aluno: ${textoAluno}
Instruções / Tema: ${infoAtividade}
Mínimo de linhas exigido: ${minLinhasExigidas}
Total de linhas escritas pelo aluno: ${totalLinhasEscritas}

Regras Lógicas de Avaliação:
Regra 1 — Checklist obrigatório da tarefa: Verifique se o texto responde ao tema da atividade.
Regra 2 — Verificação do número de linhas: Use o valor "${totalLinhasEscritas}" e compare com o mínimo "${minLinhasExigidas}".
Regra 3 — Comentário sobre o tamanho: Se o aluno escreveu ${totalLinhasEscritas} e precisava de ${minLinhasExigidas}, aponte isso de forma clara e peça mais desenvolvimento se necessário.
Regra 4 — Desenvolvimento: Se atingiu, incentive a continuar expandindo.`;

    navigator.clipboard.writeText(promptCompleto);
    window.mostrarToastSucesso("Texto copiado com sucesso!");
};

window.aplicarNegritoVivo = (el) => {
    const selecao = window.getSelection();
    if (!selecao.rangeCount) return;
    
    let html = el.innerHTML;
    if (html.includes('**')) {
        const novoHtml = html.replace(/\*\*(.*?)\*\*/g, '<b>$1</b>');
        if (html !== novoHtml) {
            el.innerHTML = novoHtml;
            const range = document.createRange();
            range.selectNodeContents(el);
            range.collapse(false);
            selecao.removeAllRanges();
            selecao.addRange(range);
        }
    }
};

window.prepararEEnviarFeedback = async (redacaoId) => {
    const campo = document.getElementById('input-feedback-prof');
    if (!campo) return;
    
    let textoParaSalvar = campo.innerHTML
        .replace(/<b>/g, '**')
        .replace(/<\/b>/g, '**')
        .replace(/<div>/g, '\n')
        .replace(/<\/div>/g, '')
        .replace(/<br>/g, '\n')
        .replace(/&nbsp;/g, ' ')
        .trim();

    await window.enviarFeedbackRedacao(redacaoId, textoParaSalvar);
};

window.enviarFeedbackRedacao = async (redacaoId, comentarioProcessado) => {
    const btn = document.getElementById('btn-finalizar-correcao');
    const userAtual = window.authMethods.getAuth().currentUser;

    if (!comentarioProcessado || comentarioProcessado.length < 5) {
        window.mostrarAvisoErro("Escreva um feedback mais detalhado antes de finalizar."); 
        return;
    }

    if (!userAtual) {
        window.mostrarAvisoErro("Sessão expirada. Refaça o login.");
        return;
    }

    // Captura os filtros antes de processar para não perdê-los no reload
    const filtroTurmaSalvo = document.getElementById('filtro-recebidas-turma') ? document.getElementById('filtro-recebidas-turma').value : "todos";
    const filtroAtividadeSalvo = document.getElementById('filtro-recebidas-titulo') ? document.getElementById('filtro-recebidas-titulo').value : "todos";

    try {
        if (btn) {
            btn.disabled = true;
            btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> ENVIANDO...';
            btn.style.opacity = "0.7";
        }

        const { doc, updateDoc, serverTimestamp } = window.fsMethods;
        const redRef = doc(window.db, "respostas_alunos", redacaoId);
        
        await updateDoc(redRef, {
            feedbackProfessor: comentarioProcessado,
            status: 'corrigida',
            dataCorrecao: serverTimestamp(),
            professorId: userAtual.uid
        });

        window.mostrarToastSucesso("Feedback enviado com sucesso!");
        
        const popup = document.getElementById('popup-escrita-feedback');
        if (popup) popup.style.display = 'none';

        const modal = document.getElementById('modal-redacao-texto');
        if (modal) modal.style.display = 'none';
        
        if (typeof window.carregarTodasRedacoesRecebidas === 'function') {
            await window.carregarTodasRedacoesRecebidas();
            
            // Reaplica os filtros após o recarregamento dos dados
            setTimeout(() => {
                const fTurma = document.getElementById('filtro-recebidas-turma');
                const fAtividade = document.getElementById('filtro-recebidas-titulo');
                
                if (fTurma) {
                    fTurma.value = filtroTurmaSalvo;
                    // Força a atualização do select de atividades baseado na turma reaplicada
                    if (typeof window.atualizarFiltroAtividadesDependente === 'function') {
                        window.atualizarFiltroAtividadesDependente();
                    }
                    if (fAtividade) fAtividade.value = filtroAtividadeSalvo;
                    
                    // Renderiza a lista respeitando os filtros restaurados
                    window.renderizarListaRecebidas();
                }
            }, 150);
        }
        
    } catch (e) {
        console.error("Erro ao enviar feedback:", e);
        window.mostrarAvisoErro("Erro ao salvar: " + e.message);
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = 'FINALIZAR CORREÇÃO';
            btn.style.opacity = "1";
        }
    }
};

window.carregarRedacoesCorrigidas = async () => {
    const container = document.getElementById('lista-corrigidas-content');
    if (!container) return;

    // Reset de segurança para garantir que o loader apareça
    container.innerHTML = `
        <div class="p4f-loader-wrapper">
            <div class="p4f-loader-ring"></div>
            <p class="p4f-loader-text-modern">Buscando correções...</p>
        </div>
    `;

    try {
        const userAtual = window.authMethods.getAuth().currentUser;
        if (!userAtual) return;

        // Criamos a consulta do Firebase
        const q = query(
            collection(db, "respostas_alunos"), 
            where("status", "==", "corrigida"),
            where("professorId", "==", userAtual.uid),
            where("tipo", "==", "escrita"),
            orderBy("dataCorrecao", "desc")
        );

        const [snap] = await Promise.all([
            getDocs(q),
            new Promise(resolve => setTimeout(resolve, 2000))
        ]);

        corrigidasCache = [];
        snap.forEach(d => {
            corrigidasCache.push({ id: d.id, ...d.data() });
        });

        if (corrigidasCache.length === 0) {
            container.innerHTML = '<p style="padding:40px; color:#64748b; text-align:center; font-weight:700;">Você ainda não possui redações corrigidas.</p>';
            return;
        }

        paginaAtualCorrigidas = 1;
        
        // Agora que os dados estão no cache e o tempo passou, renderizamos tudo de uma vez
        window.renderizarListaCorrigidas();

    } catch (e) { 
        console.error("Erro ao carregar corrigidas:", e);
        container.innerHTML = `
            <div style="padding:40px; text-align:center;">
                <p style="color:#ef4444; font-weight:700;">Erro ao carregar a lista.</p>
                <p style="font-size:11px; color:#64748b; margin-bottom:15px;">Verifique sua conexão ou índices do banco.</p>
                <button onclick="window.carregarRedacoesCorrigidas()" style="background:#003058; color:white; border:none; padding:10px 20px; border-radius:8px; cursor:pointer;">Tentar Novamente</button>
            </div>`;
    }
};

window.excluirRedacaoRecebida = (id) => {
    window.confirmarExclusaoModal(async () => {
        try {
            const { doc, deleteDoc } = window.fsMethods;
            await deleteDoc(doc(window.db, "redacoes", id));
            window.mostrarToastSucesso("Redação removida com sucesso!");
            window.carregarTodasRedacoesRecebidas();
        } catch (e) {
            alert("Erro ao excluir redação.");
        }
    });
};

window.renderizarListaCorrigidas = async () => {
    const container = document.getElementById('lista-corrigidas-content');
    if (!container) return;

    if (corrigidasCache.length === 0) {
        container.innerHTML = '<p style="padding:40px; color:#64748b; text-align:center; font-weight:700;">Nenhuma redação corrigida encontrada.</p>';
        return;
    }

    // Criar estrutura de filtros se não existir
    if (!document.getElementById('container-filtro-corrigidas')) {
        container.innerHTML = `
            <div id="container-filtro-corrigidas" style="display: flex; justify-content: flex-end; align-items: center; gap: 12px; margin-bottom: 15px; padding: 0 15px;">
                <label style="margin:0; font-size:10px; color:#94a3b8; font-weight:700;">TURMA:</label>
                <select id="filtro-corrigidas-turma" class="input-premium" style="width:160px; margin:0; height:32px; font-size:11px; padding:0 10px;" onchange="window.paginaAtualCorrigidas=1; window.renderizarListaCorrigidas()">
                    <option value="todos">TODAS AS TURMAS</option>
                </select>
                <label style="margin:0; font-size:10px; color:#94a3b8; font-weight:700;">ATIVIDADE:</label>
                <select id="filtro-corrigidas-titulo" class="input-premium" style="width:200px; margin:0; height:32px; font-size:11px; padding:0 10px;" onchange="window.paginaAtualCorrigidas=1; window.renderizarListaCorrigidas()">
                    <option value="todos">TODAS AS ATIVIDADES</option>
                </select>
            </div>
            <div id="lista-corrigidas-dados"></div>`;

        const fTurma = document.getElementById('filtro-corrigidas-turma');
        const fTitulo = document.getElementById('filtro-corrigidas-titulo');
        const userAtual = window.authMethods.getAuth().currentUser;
        
        if (!window.nomesTurmasMap) window.nomesTurmasMap = {};
        
        const qT = query(collection(db, "turmas"), where("professorResponsavelId", "==", userAtual.uid));
        const snapT = await getDocs(qT);
        
        const turmasUnicas = [];
        snapT.forEach(tDoc => {
            const tData = tDoc.data();
            const nomeExibicao = (tData.nomeCustomizado || tData.nome || tData.senha).toUpperCase();
            window.nomesTurmasMap[tData.senha] = nomeExibicao;
            turmasUnicas.push(nomeExibicao);
        });

        [...new Set(turmasUnicas)].sort().forEach(t => {
            const opt = document.createElement('option');
            opt.value = t; opt.innerText = t;
            fTurma.appendChild(opt);
        });

        window.atualizarFiltroAtividadesCorrigidas = () => {
            const turmaSel = fTurma.value;
            const titulos = corrigidasCache
                .filter(r => {
                    const nomeT = window.nomesTurmasMap[r.turma || r.turmaId] || 'GERAL';
                    return turmaSel === "todos" || nomeT === turmaSel;
                })
                .map(r => r.tituloAtividade);
            
            const titulosUnicos = [...new Set(titulos)].sort();
            fTitulo.innerHTML = '<option value="todos">TODAS AS ATIVIDADES</option>';
            titulosUnicos.forEach(t => {
                const opt = document.createElement('option');
                opt.value = t; opt.innerText = (t || 'SEM TÍTULO').toUpperCase();
                fTitulo.appendChild(opt);
            });
        };
        fTurma.addEventListener('change', window.atualizarFiltroAtividadesCorrigidas);
        window.atualizarFiltroAtividadesCorrigidas();
    }

    const fTurma = document.getElementById('filtro-corrigidas-turma');
    const fTitulo = document.getElementById('filtro-corrigidas-titulo');
    const containerDados = document.getElementById('lista-corrigidas-dados');

    const filtrados = corrigidasCache.filter(r => {
        const nomeT = window.nomesTurmasMap[r.turma || r.turmaId] || 'GERAL';
        const matchTurma = fTurma.value === "todos" || nomeT === fTurma.value;
        const matchTitulo = fTitulo.value === "todos" || r.tituloAtividade === fTitulo.value;
        return matchTurma && matchTitulo;
    });

    const totalPaginas = Math.ceil(filtrados.length / 6);
    if (window.paginaAtualCorrigidas > totalPaginas && totalPaginas > 0) window.paginaAtualCorrigidas = totalPaginas;

    const inicio = (window.paginaAtualCorrigidas - 1) * 6;
    const listaFinal = filtrados.slice(inicio, inicio + 6);

    if (listaFinal.length === 0) {
        containerDados.innerHTML = '<p style="padding:40px; color:#64748b; text-align:center; font-weight:700;">Nenhuma redação encontrada para os filtros selecionados.</p>';
        return;
    }

    if (!window.cacheFeedbackVer) window.cacheFeedbackVer = {};

    let htmlCards = listaFinal.map(red => {
        const dataEx = red.dataCorrecao?.toDate ? red.dataCorrecao.toDate().toLocaleDateString('pt-BR') : '---';
        const nomeT = window.nomesTurmasMap[red.turma || red.turmaId] || 'GERAL';
        
        window.cacheFeedbackVer[red.id] = {
            aluno: red.alunoNome || 'Sem Nome',
            feedback: red.feedbackProfessor || '',
            id: red.id
        };

        return `
            <div class="card-premium" style="margin-bottom:12px; padding:0 15px; display:flex; align-items:center; height: 55px; border-left: 5px solid #10b981; background: #fff; border-radius: 8px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1);">
                <div style="flex: 2.5; display: flex; align-items: center; gap: 15px; overflow: hidden;">
                    <span style="font-size: 11px; color: #10b981; font-weight: 900; white-space: nowrap; text-transform: uppercase;">${nomeT}</span>
                    <h3 style="margin:0; color:#003058; font-size:13px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; text-transform: uppercase; font-weight: 800;">${red.alunoNome || 'Estudante'}</h3>
                </div>
                <div style="flex: 2; text-align: center; overflow: hidden;">
                    <span style="font-size: 11px; color: #64748b; font-weight: 700; text-transform: uppercase; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; display: block;">
                        ${(red.tituloAtividade || 'Sem Título').toUpperCase()}
                    </span>
                </div>
                <div style="flex: 2; display: flex; justify-content: flex-end; align-items: center; gap: 15px;">
                    <span style="font-size: 10px; color: #10b981; font-weight: 800; text-transform: uppercase; background: #f0fdf4; padding: 4px 10px; border-radius: 6px;">${dataEx}</span>
                    <div style="display: flex; gap: 6px;">
                        <button onclick="window.visualizarFeedbackCorrigido('${red.id}')" style="background: #f1f5f9; color: #003058; border: none; width: 35px; height: 35px; border-radius: 8px; cursor: pointer; display: flex; align-items: center; justify-content: center;"><i class="fa-solid fa-eye"></i></button>
                        <button onclick="window.abrirModalEditarFeedback('${red.id}')" style="background: #f1f5f9; color: #003058; border: none; width: 35px; height: 35px; border-radius: 8px; cursor: pointer; display: flex; align-items: center; justify-content: center;"><i class="fa-solid fa-pen-to-square"></i></button>
                    </div>
                </div>
            </div>`;
    }).join('');

    if (totalPaginas > 1) {
        htmlCards += `<div style="display:flex; justify-content:center; align-items:center; gap:8px; margin-top:30px; margin-bottom: 20px;">`;
        for (let i = 1; i <= totalPaginas; i++) {
            const estaAtiva = i === window.paginaAtualCorrigidas;
            htmlCards += `
                <button onclick="window.paginaAtualCorrigidas=${i}; window.renderizarListaCorrigidas()" style="
                    width: 40px; height: 40px; border-radius: 10px; 
                    border: 1px solid ${estaAtiva ? '#003058' : '#e2e8f0'}; 
                    background: ${estaAtiva ? '#003058' : 'white'}; 
                    color: ${estaAtiva ? 'white' : '#64748b'}; 
                    font-weight: 700; cursor: pointer; transition: all 0.2s; 
                    display: flex; align-items: center; justify-content: center;
                ">${i}</button>`;
        }
        htmlCards += `</div>`;
    }
    containerDados.innerHTML = htmlCards;
};

window.mudarPaginaCorrigidas = (dir) => {
    paginaAtualCorrigidas += dir;
    window.renderizarListaCorrigidas();
};

window.mostrarToastSucesso = (mensagem) => {
    const toast = document.createElement('div');
    toast.className = 'toast-sucesso';
    // Forçamos o z-index para ser maior que o do modal (100000)
    toast.style.zIndex = "200000";
    toast.innerHTML = `<i class="fa-solid fa-circle-check"></i> ${mensagem}`;
    document.body.appendChild(toast);
    
    setTimeout(() => {
        toast.style.animation = 'slideIn 0.5s ease-in reverse';
        setTimeout(() => toast.remove(), 500);
    }, 3000);
};

window.visualizarFeedbackCorrigido = (id) => {
    const dados = window.cacheFeedbackVer[id];
    if (!dados) return;

    const modal = document.createElement('div');
    modal.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.7);z-index:10005;display:flex;align-items:center;justify-content:center;padding:20px;backdrop-filter:blur(4px);';
    
    modal.innerHTML = `
        <div style="background:white; border-radius:20px; max-width:550px; width:100%; padding:30px; position:relative; animation: slideUp 0.3s ease; font-family: 'Inter', sans-serif;">
            <button onclick="this.parentElement.parentElement.remove()" style="position:absolute; top:15px; right:15px; border:none; background:#f1f5f9; width:35px; height:35px; border-radius:50%; cursor:pointer; color:#64748b; font-size:20px;">&times;</button>
            <h2 style="color:#003058; margin:0 0 20px 0; font-size:1.1rem; font-weight:900; text-transform:uppercase; border-bottom:2px solid #f1f5f9; padding-bottom:10px;">Visualizar Feedback</h2>
            <p style="font-size: 11px; color: #94a3b8; font-weight: 800; text-transform: uppercase; margin-bottom: 10px;">ALUNO: ${dados.aluno}</p>
            <div style="background:#f8fafc; padding:20px; border-radius:12px; color:#334155; font-size:15px; line-height:1.6; max-height:400px; overflow-y:auto; border:1px solid #e2e8f0; white-space:pre-wrap; text-align: left;">${dados.feedback}</div>
            <button onclick="this.parentElement.parentElement.remove()" style="width:100%; margin-top:25px; padding:15px; background:#003058; color:white; border:none; border-radius:12px; font-weight:800; cursor:pointer; text-transform:uppercase; letter-spacing: 1px;">FECHAR JANELA</button>
        </div>
    `;
    document.body.appendChild(modal);
};

window.abrirModalEditarFeedback = (id) => {
    const dados = window.cacheFeedbackVer[id];
    if (!dados) return;

    const modal = document.createElement('div');
    modal.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.7);z-index:10005;display:flex;align-items:center;justify-content:center;padding:20px;backdrop-filter:blur(4px);';
    
    modal.innerHTML = `
        <div style="background:white; border-radius:20px; max-width:600px; width:100%; padding:30px; position:relative; animation: slideUp 0.3s ease; font-family: 'Inter', sans-serif;">
            <h2 style="color:#003058; margin:0 0 5px 0; font-size:1.1rem; font-weight:900; text-transform:uppercase;">Editar Correção</h2>
            <p style="color:#94a3b8; font-size:11px; margin-bottom:20px; font-weight:800; text-transform: uppercase;">ALUNO: ${dados.aluno}</p>
            
            <textarea id="edit-feedback-text" style="width:100%; min-height:250px; padding:15px; border:2px solid #edf2f7; border-radius:12px; background:#f8fafc; font-family:inherit; font-size:14px; color:#334155; resize:none; outline:none; box-sizing: border-box;" spellcheck="false" autocomplete="off">${dados.feedback}</textarea>
            
            <div style="display:flex; gap:10px; margin-top:25px;">
                <button onclick="this.parentElement.parentElement.parentElement.remove()" style="flex:1; padding:15px; background:#f1f5f9; color:#64748b; border:none; border-radius:12px; font-weight:800; cursor:pointer; text-transform:uppercase;">CANCELAR</button>
                <button id="btn-salvar-edit" onclick="window.salvarEdicaoFeedback('${id}')" style="flex:1; padding:15px; background:#003058; color:white; border:none; border-radius:12px; font-weight:800; cursor:pointer; text-transform:uppercase;">SALVAR ALTERAÇÕES</button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
};

window.abrirPopUpEscritaFeedback = (id) => {
    let popup = document.getElementById('popup-escrita-feedback');
    if (!popup) {
        popup = document.createElement('div');
        popup.id = 'popup-escrita-feedback';
        document.body.appendChild(popup);
    }

    popup.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.6);display:flex;justify-content:center;align-items:center;z-index:100005;backdrop-filter:blur(4px);';
    popup.style.display = 'flex';

    popup.innerHTML = `
        <div onclick="event.stopPropagation()" style="background:white; padding:25px; border-radius:20px; width:95%; max-width:650px; max-height:90vh; box-shadow:0 25px 50px -12px rgba(0,0,0,0.3); animation: fadeIn 0.2s ease; display:flex; flex-direction:column;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:20px; border-bottom: 2px solid #f1f5f9; padding-bottom: 15px;">
                <h3 style="margin:0; color:#003058; font-size:18px; font-weight:900; text-transform:uppercase;">Escrever Feedback</h3>
                <button onclick="document.getElementById('popup-escrita-feedback').style.display='none'" style="background:#f1f5f9; border:none; width:32px; height:32px; border-radius:50%; font-size:18px; cursor:pointer; color:#64748b; display:flex; align-items:center; justify-content:center;">✕</button>
            </div>
            
            <div id="input-feedback-prof" 
                 contenteditable="true" 
                 style="width:100%; height:400px; max-height:400px; border:2px solid #edf2f7; border-radius:12px; padding:20px; font-family:inherit; margin-bottom:20px; outline:none; overflow-y:auto; background:#f8fafc; line-height:1.6; font-size:15px; color:#334155; box-sizing: border-box;"
                 oninput="window.aplicarNegritoVivo(this)"
                 placeholder="Digite ou cole o feedback aqui..."
                 spellcheck="false"></div>

            <div style="display:flex; gap:12px;">
                <button onclick="document.getElementById('popup-escrita-feedback').style.display='none'" style="flex:1; padding:15px; border:1px solid #e2e8f0; border-radius:12px; background:white; color:#64748b; font-weight:800; cursor:pointer; text-transform:uppercase;">CANCELAR</button>
                <button id="btn-finalizar-correcao" onclick="window.prepararEEnviarFeedback('${id}')" style="flex:2; background:#003058; color:white; border:none; padding:15px; border-radius:12px; cursor:pointer; font-weight:900; text-transform:uppercase; letter-spacing:0.5px;">FINALIZAR CORREÇÃO</button>
            </div>
        </div>
    `;

   // Garante o foco e trava o scroll da página externa
    setTimeout(() => {
        const inputFeedback = document.getElementById('input-feedback-prof');
        if (inputFeedback) {
            // Foca no campo
            inputFeedback.focus({ preventScroll: true });

            // Evento para capturar o momento da colagem e impedir o salto de página
            inputFeedback.onpaste = () => {
                const scrollAtual = window.scrollY;
                setTimeout(() => {
                    window.scrollTo(0, scrollAtual);
                    document.documentElement.scrollTop = scrollAtual;
                }, 10);
            };

            // Reset inicial para garantir que abriu no topo
            window.scrollTo(0, 0);
            if(document.getElementById('render-content')) {
                document.getElementById('render-content').scrollTop = 0;
            }
        }
    }, 100);
};

return `
    <style>
        .escrita-container { width: 100%; font-family: 'Inter', sans-serif; padding: 20px; box-sizing: border-box; }
        .header-prof h1 { font-size: 28px; font-weight: 800; color: #003058; text-transform: uppercase; margin-bottom: 20px; }
        .main-tabs { display: flex; gap: 10px; margin-bottom: 20px; border-bottom: 2px solid #e2e8f0; }
        .main-tab-btn { padding: 10px 20px; border: none; background: none; cursor: pointer; font-weight: 700; color: #64748b; font-size: 13px; }
        .main-tab-btn.active { color: #003058; border-bottom: 3px solid #003058; }
        .card-premium { background: #fff; border-radius: 12px; box-shadow: 0 4px 12px rgba(0,0,0,0.05); border: 1px solid #eef2f6; width: 100%; box-sizing: border-box; }
        .input-premium { width: 100%; padding: 12px; border: 1px solid #e2e8f0; border-radius: 8px; background: #f8fafc; margin-bottom: 15px; box-sizing: border-box; font-family: inherit; }
        .btn-turma-pill { padding: 8px 16px; border: 1px solid #e2e8f0; background: #fff; border-radius: 20px; cursor: pointer; font-size: 11px; font-weight: 700; margin-right: 5px; margin-bottom: 5px;}
        .btn-turma-pill.active { background: #003058; color: white; border-color: #003058; }
        .btn-publish { background: #003058; color: white; border: none; padding: 15px; border-radius: 10px; font-weight: 700; cursor: pointer; flex: 1; }
        .btn-photo { background: #f1f5f9; color: #003058; border: none; width: 50px; border-radius: 10px; cursor: pointer; display: flex; align-items: center; justify-content: center; font-size: 20px; }
        .tag-turma-simple { font-size: 10px; font-weight: 800; color: #003058; background: #e2e8f0; border-radius: 4px; text-transform: uppercase; }
        .tab-pane-escrita { display: none; }

        @keyframes fadeIn {
    from { opacity: 0; transform: translateY(10px); }
    to { opacity: 1; transform: translateY(0); }
}

/* --- LOADING ULTRA MODERNO PLATAFOUR --- */
.p4f-loader-wrapper {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    min-height: 50vh;
    width: 100%;
    gap: 30px;
    position: relative;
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
    position: relative;
}

.p4f-loader-ring::after {
    content: "";
    position: absolute;
    inset: -10px;
    background: inherit;
    border-radius: inherit;
    filter: blur(15px);
    opacity: 0.4;
    animation: p4fPulseGlow 1.8s ease-in-out infinite;
}

.p4f-loader-text-modern {
    color: #003058;
    font-size: 18px;
    font-weight: 800;
    letter-spacing: -1px;
    text-transform: uppercase;
    margin: 0;
    animation: p4fPulseText 1.8s ease-in-out infinite;
}

@keyframes p4fSpinModern {
    to { transform: rotate(360deg); }
}

@keyframes p4fPulseGlow {
    0%, 100% { opacity: 0.4; transform: scale(1); }
    50% { opacity: 0.8; transform: scale(1.05); }
}

@keyframes p4fPulseText {
    0%, 100% { opacity: 1; transform: translateY(0); }
    50% { opacity: 0.7; transform: translateY(3px); }
}

/* Estilo da Folha de Caderno para o Professor */
.linha-pautada-view { 
    position: relative; 
    background: #fff; 
    padding-left: 55px; 
    background-image: linear-gradient(#e5e7eb 1px, transparent 1px); 
    background-size: 100% 30px; 
    line-height: 30px; 
    height: 750px; /* 25 linhas x 30px exatos */
}
.texto-aluno-display { 
    width: 100%; 
    height: 750px; 
    background: transparent; 
    border: none; 
    font-family: 'Kalam', cursive; 
    font-size: 18px; 
    color: #2c3e50; 
    padding: 0 15px; 
    line-height: 30px; 
    white-space: pre-wrap; 
    word-wrap: break-word;
    display: block; 
    box-sizing: border-box; 
}
.margem-numerica-view div {
    height: 30px;
    display: flex;
    align-items: center;
    justify-content: center;
}
.folha-caderno-view { 
    background: #fff; 
    border-radius: 4px; 
    box-shadow: 0 5px 15px rgba(0,0,0,0.1); 
    border: 1px solid #d1d5db; 
    position: relative; 
    width: 100%; 
    margin: 15px 0; 
    max-height: 60vh; /* Limita a altura da folha na tela */
    overflow-y: auto; /* Scroll apenas se a folha for maior que o espaço disponível */
    scrollbar-width: thin;
}
.margem-numerica-view { 
    position: absolute; left: 0; top: 0; bottom: 0; width: 40px; 
    text-align: center; color: #94a3b8; font-family: monospace; 
    font-size: 11px; border-right: 1px solid #fca5a5; 
}
.margem-vermelha-view { 
    position: absolute; left: 50px; top: 0; bottom: 0; width: 1px; 
    background: #fca5a5; opacity: 0.5; 
}
    /* Estilo do Toast Moderno */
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

/* Estilo do Modal de Confirmação */
.confirm-overlay {
    position: fixed; top: 0; left: 0; width: 100%; height: 100%;
    background: rgba(0,0,0,0.5); backdrop-filter: blur(4px);
    display: flex; justify-content: center; align-items: center; z-index: 10001;
}
.confirm-card {
    background: white; padding: 25px; border-radius: 16px; width: 90%; max-width: 350px;
    text-align: center; box-shadow: 0 20px 25px -5px rgba(0,0,0,0.2);
}
.confirm-buttons { display: flex; gap: 10px; margin-top: 20px; }
.btn-cancel { flex: 1; padding: 12px; border: 1px solid #e2e8f0; border-radius: 8px; cursor: pointer; font-weight: 700; background: #fff; }
.btn-confirm-del { flex: 1; padding: 12px; background: #ef4444; color: white; border: none; border-radius: 8px; cursor: pointer; font-weight: 700; }

.paginacao-simples {
    display: flex;
    justify-content: center;
    align-items: center;
    gap: 8px;
    margin-top: 5px;
    margin-bottom: 20px;
}

.paginacao-simples button {
    padding: 6px 12px;
    border-radius: 6px;
    border: 1px solid #e2e8f0;
    background: white;
    color: #64748b;
    font-weight: 700;
    cursor: pointer;
    transition: all 0.2s;
}

.paginacao-simples button.ativa {
    border-color: #003058;
    background: #003058;
    color: white;
}
    </style>

    <div class="escrita-container">
        <div class="header-prof"><h1>ESCRITA</h1></div>
        <div class="main-tabs">
            <button id="tab-btn-criar" class="main-tab-btn active" onclick="window.switchMainTabEscrita('criar')">CRIAR PROPOSTA</button>
            <button id="tab-btn-lista" class="main-tab-btn" onclick="window.switchMainTabEscrita('lista')">ENVIADAS</button>
            <button id="tab-btn-recebidas" class="main-tab-btn" onclick="window.switchMainTabEscrita('recebidas')">RECEBIDAS</button>
            <button id="tab-btn-corrigidas" class="main-tab-btn" onclick="window.switchMainTabEscrita('corrigidas')">CORRIGIDAS</button>
            <button id="tab-btn-pendentes" class="main-tab-btn" onclick="window.switchMainTabEscrita('pendentes')">PENDENTES</button>
        </div>

        <div id="pane-criar" class="tab-pane-escrita" style="display:block;">
            <div class="card-premium" style="padding: 25px;">
                <label style="font-size: 10px; font-weight: 700; color: #94a3b8; text-transform: uppercase;">Selecione o semestre:</label>
                <div id="turma-pills-escrita" style="display:flex; flex-wrap:wrap; gap:5px; margin: 10px 0 20px 0;"></div>
                
                <div style="display: flex; gap: 15px; width: 100%;">
                    <div style="flex: 2;">
                        <label style="font-size: 10px; font-weight: 700; color: #94a3b8; text-transform: uppercase;">Título da Atividade:</label>
                        <input type="text" id="titulo-escrita-prof" class="input-premium" placeholder="Ex: Minha família" maxlength="100" autocomplete="off">
                    </div>
                    <div style="flex: 1;">
                    <label style="font-size: 10px; font-weight: 700; color: #94a3b8; text-transform: uppercase;">Prazo:</label>
                    <input type="date" id="prazo-escrita-prof" class="input-premium" onfocus="this.min=new Date().toISOString().split('T')[0]">
                    </div>
                </div>

                <label style="font-size: 10px; font-weight: 700; color: #94a3b8; text-transform: uppercase;">Instruções / Tema:</label>
                <textarea class="input-premium" style="min-height: 120px;" placeholder="Digite aqui o tema..." autocomplete="off" spellcheck="false"></textarea>

                <div id="container-preview-img" style="display:none; margin-bottom:15px; background:#f8fafc; padding:10px; border-radius:8px; align-items:center; gap:10px; position: relative; width: fit-content;">
                    <img id="preview-img-escrita" style="width:60px; height:60px; border-radius:6px; object-fit:cover; border:2px solid #003058;">
                    <button id="btn-remover-foto-escrita" onclick="window.removerFotoEscrita()" style="position:absolute; top:-5px; right:-5px; background:#ef4444; color:white; border:none; border-radius:50%; width:20px; height:20px; cursor:pointer; font-size:12px; display:flex; align-items:center; justify-content:center;">×</button>
                    <span id="texto-trocar-foto" style="font-size:11px; color:#64748b;">Clique na foto para trocar</span>
                </div>

                <script>
                    window.triggerClickInputFile = () => {
                        const input = document.getElementById('file-escrita-img');
                        if (input) input.click();
                    };
                </script>
                <div style="display: flex; gap: 10px;">
                    <button type="button" class="btn-photo" onclick="window.triggerClickInputFile()"><i class="fa-solid fa-camera"></i></button>
                    <input type="file" id="file-escrita-img" style="display:none" accept="image/*" onchange="window.handleImagePreview(this)">
                    <button type="button" class="btn-publish" onclick="window.enviarRedacaoProfessor()">PUBLICAR AGORA</button>
                </div>
            </div>
        </div>

        <div id="pane-lista" class="tab-pane-escrita">
            <div id="lista-propostas-content" style="display: flex; flex-direction: column; width: 100%;"></div>
        </div>

       <div id="pane-recebidas" class="tab-pane-escrita">
    <div id="grid-turmas-escrita" style="display: flex; flex-direction: column; width: 100%;"></div>
</div>

<div id="pane-corrigidas" class="tab-pane-escrita">
    <div id="lista-corrigidas-content" style="display: flex; flex-direction: column; width: 100%;"></div>
</div>

<div id="pane-pendentes" class="tab-pane-escrita">
    <div id="lista-pendentes-content" style="display: flex; flex-direction: column; width: 100%;"></div>
</div>

    </div>`;
});