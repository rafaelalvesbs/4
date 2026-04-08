// Variáveis persistentes fora do Router para economia de leituras
window.cacheMateriaisProfessor = window.cacheMateriaisProfessor || null;
window.cacheTurmasProfessor = window.cacheTurmasProfessor || null;
window.unsubscribeMateriaisProf = window.unsubscribeMateriaisProf || null;

window.Router.register('materialdeapoioprofessorclm', async () => {
    // BLOQUEIO MOBILE PADRONIZADO (IGUAL GRAMÁTICA)
    if (window.innerWidth < 1024) {
        return `
            <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; height: 80vh; text-align: center; padding: 30px; font-family: 'Inter', sans-serif;">
                <div style="background: #fff1f2; width: 70px; height: 70px; border-radius: 20px; display: flex; align-items: center; justify-content: center; margin-bottom: 20px; border: 2px solid #e11d48;">
                    <i class="fa-solid fa-laptop" style="color:#e11d48; font-size: 1.8rem;"></i>
                </div>
                <h2 style="color: #0f172a; font-weight: 800; margin-bottom: 12px; letter-spacing: -0.5px;">Painel Exclusivo para Desktop</h2>
                <p style="color: #64748b; max-width: 320px; line-height: 1.6; font-size: 0.95rem;">
                    O gerenciamento de <strong>Materiais de Apoio</strong> requer uma tela maior para melhor organização dos arquivos e visualização das turmas. Por favor, acesse através de um computador.
                </p>
                <button onclick="window.location.hash = '#home'" style="margin-top: 30px; padding: 14px 30px; background: #003058; color: white; border: none; border-radius: 12px; font-weight: 700; cursor: pointer; transition: 0.2s;">
                    Voltar ao Início
                </button>
            </div>
        `;
    }

    const db = window.db;
    const { collection, getDocs, addDoc, serverTimestamp, query, where, onSnapshot, deleteDoc, doc } = window.fsMethods;
    const auth = window.authMethods.getAuth();
    const userLogado = auth.currentUser;

    window.paginaAtualMateriais = window.paginaAtualMateriais || 1;

    // --- SISTEMA DE ALERTAS E TOASTS ---
    window.mostrarToastMaterial = () => {
        const toast = document.getElementById('toastMaterialCriado');
        if(!toast) return;
        toast.style.opacity = '1';
        toast.style.transform = 'translateY(0)';
        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transform = 'translateY(-20px)';
        }, 2500);
    };

    window.confirmarExclusaoMaterial = (id) => {
        const modal = document.getElementById('modal-confirm-material');
        if(!modal) return;
        modal.style.display = 'flex';
        window.pendingMaterialAction = async () => {
            try {
                await deleteDoc(doc(db, "materialdeapoioprofessorclm", id));
                modal.style.display = 'none';
            } catch (e) {
                console.error(e);
                alert("Erro ao excluir.");
            }
        };
    };

    // --- LÓGICA DE UPLOAD ---
    window.handleMaterialUpload = async () => {
        const tipoMaterial = document.getElementById('tipo-upload-material').value;
        const tituloInput = document.getElementById('titulo-material');
        const semestreAtivo = document.querySelector('.btn-turma-pill.active');
        const btn = document.getElementById('btn-upload-material');
        
        let finalUrl = "";
        let finalNomeArquivo = "";

        if (!tituloInput.value || !semestreAtivo) {
            alert("Preencha o título e selecione o semestre.");
            return;
        }

        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> PROCESSANDO...';

        try {
            if (tipoMaterial === 'file') {
                const fileInput = document.getElementById('input-arquivo-material');
                if (!fileInput.files[0]) throw new Error("Selecione um arquivo.");
                
                const file = fileInput.files[0];
                finalNomeArquivo = file.name.trim();
                const storageRef = window.storageMethods.ref(window.storage, `material_apoio/${userLogado.uid}/${Date.now()}_${file.name}`);
                const snapshot = await window.storageMethods.uploadBytes(storageRef, file);
                finalUrl = await window.storageMethods.getDownloadURL(snapshot.ref);
            } else {
                const linkInput = document.getElementById('input-link-material');
                if (!linkInput.value) throw new Error("Cole o link do site.");
                finalUrl = linkInput.value.trim();
                finalNomeArquivo = "website.html"; // Sufixo para o sistema identificar como link
            }

            const semestreFinal = semestreAtivo.dataset.nome.trim().toUpperCase();
            const professorIdFinal = userLogado.uid.trim();

            await addDoc(collection(db, "materialdeapoioprofessorclm"), {
                titulo: tituloInput.value.trim().toUpperCase(),
                semestre: semestreFinal,
                nomeArquivo: finalNomeArquivo,
                tipoArquivo: tipoMaterial === 'file' ? "file" : "link",
                arquivoUrl: finalUrl,
                professorId: professorIdFinal,
                nomeProfessor: userLogado.displayName || "Professor",
                dataEnvio: serverTimestamp(),
                buscaChave: `${professorIdFinal}_${semestreFinal}`
            });

            window.mostrarToastMaterial();
            tituloInput.value = '';
            if(document.getElementById('input-arquivo-material')) document.getElementById('input-arquivo-material').value = '';
            if(document.getElementById('input-link-material')) document.getElementById('input-link-material').value = '';
            window.cacheMateriaisProfessor = null;

        } catch (error) {
            console.error("Erro no upload:", error);
            alert(error.message || "Erro ao publicar material.");
        } finally {
            btn.disabled = false;
            btn.innerHTML = '<i class="fa-solid fa-paper-plane"></i> PUBLICAR';
        }
    };

    // --- PAGINAÇÃO ---
    window.irParaPaginaMateriais = (num) => {
        window.paginaAtualMateriais = num;
        window.renderizarListaMateriais();
    };

    // --- RENDERIZAÇÃO DA LISTA ---
    window.renderizarListaMateriais = () => {
        const container = document.getElementById('lista-materiais-dados');
        if (!container) return;

        const filtroSemestre = document.getElementById('filtro-material-semestre').value;
        const todosMateriais = window.cacheMateriaisProfessor || [];

        const filtrados = todosMateriais.filter(m => 
            filtroSemestre === 'todos' || m.semestre === filtroSemestre
        );

        if (filtrados.length === 0) {
            container.innerHTML = `<p style="text-align:center; color:#64748b; padding:40px;">Nenhum material encontrado.</p>`;
            return;
        }

        const itensPorPagina = 4;
        const totalPaginas = Math.ceil(filtrados.length / itensPorPagina);
        
        if (window.paginaAtualMateriais > totalPaginas) window.paginaAtualMateriais = totalPaginas;

        const inicio = (window.paginaAtualMateriais - 1) * itensPorPagina;
        const itensPagina = filtrados.slice(inicio, inicio + itensPorPagina);

        let htmlCards = itensPagina.map(m => {
            // Extração limpa da extensão (igual ao aluno)
            const nomeParaExt = m.nomeArquivo || "";
            const ext = nomeParaExt.split('.').pop().toLowerCase();
            
            let iconStyle = { label: 'FILE', color: '#64748b', bg: '#f1f5f9', icon: 'fa-file' };

            if (m.tipoArquivo === 'link' || ext === 'html') iconStyle = { label: 'LINK', color: '#003058', bg: '#e0f2fe', icon: 'fa-globe' };
            else if (ext === 'pdf') iconStyle = { label: 'PDF', color: '#e11d48', bg: '#fff1f2', icon: 'fa-file-lines' };
            else if (['doc', 'docx'].includes(ext)) iconStyle = { label: 'WORD', color: '#2563eb', bg: '#eff6ff', icon: 'fa-file-word' };
            else if (['xls', 'xlsx', 'csv'].includes(ext)) iconStyle = { label: 'EXCEL', color: '#16a34a', bg: '#f0fdf4', icon: 'fa-file-excel' };
            else if (['ppt', 'pptx'].includes(ext)) iconStyle = { label: 'PPT', color: '#ea580c', bg: '#fff7ed', icon: 'fa-file-powerpoint' };
            else if (['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext)) iconStyle = { label: 'IMG', color: '#8b5cf6', bg: '#f5f3ff', icon: 'fa-file-image' };
            else if (['mp3', 'wav', 'ogg'].includes(ext)) iconStyle = { label: 'AUDIO', color: '#0ea5e9', bg: '#f0f9ff', icon: 'fa-file-audio' };
            else if (['mp4', 'mov', 'avi'].includes(ext)) iconStyle = { label: 'VIDEO', color: '#f43f5e', bg: '#fff1f2', icon: 'fa-file-video' };

            return `
            <div class="card-premium-list" style="margin-bottom:10.5px; padding:0 15px; border-left:4px solid #003058; background:#fff; border-radius:8px; display:flex; align-items:center; box-shadow: 0 2px 4px rgba(0,0,0,0.05); height: 50px; box-sizing: border-box;">
                <div style="flex: 0.5; display: flex; align-items: center;">
                    <div style="background: ${iconStyle.bg}; color: ${iconStyle.color}; border: 1px solid ${iconStyle.color}33; padding: 4px; min-width: 42px; display: flex; flex-direction: column; align-items: center; justify-content: center; border-radius: 6px; gap: 1px;">
                        <i class="fa-solid ${iconStyle.icon}" style="font-size: 14px;"></i>
                        <span style="font-size: 7px; font-weight: 900; letter-spacing: 0.3px; line-height: 1;">${iconStyle.label}</span>
                    </div>
                </div>
                <div style="flex: 3; padding-left: 15px; overflow: hidden;">
                    <h3 style="margin:0; color:#003058; font-size:14px; font-weight:700; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${m.titulo}</h3>
                </div>
                <div style="flex: 1.5; display: flex; justify-content: flex-end; align-items: center; gap: 15px;">
                    <span style="color: #64748b; font-size: 10px; font-weight: 800; background: #f8fafc; padding: 2px 10px; border-radius: 4px; border: 1px solid #e2e8f0; white-space:nowrap;">${m.semestre}</span>
                    <div style="display: flex; gap: 8px;">
                        <a href="${m.arquivoUrl}" target="_blank" style="text-decoration:none; background:#f1f5f9; color:#003058; border:none; border-radius:6px; width:34px; height:34px; cursor:pointer; display:flex; align-items:center; justify-content:center;">
                            <i class="fa-solid fa-download"></i>
                        </a>
                        <button onclick="window.confirmarExclusaoMaterial('${m.id}')" style="background:#fee2e2; color:#ef4444; border:none; border-radius:6px; width:34px; height:34px; cursor:pointer; display:flex; align-items:center; justify-content:center;">
                            <i class="fa-solid fa-trash-can"></i>
                        </button>
                    </div>
                </div>
            </div>`;
        }).join('');

        let htmlPaginacao = '';
        if (totalPaginas > 1) {
            const delta = 1;
            const paginasMostradas = [];
            const itensPaginacao = [];
            for (let i = 1; i <= totalPaginas; i++) {
                if (i === 1 || i === totalPaginas || (i >= window.paginaAtualMateriais - delta && i <= window.paginaAtualMateriais + delta)) {
                    paginasMostradas.push(i);
                }
            }
            let anterior;
            for (let i of paginasMostradas) {
                if (anterior) {
                    if (i - anterior === 2) itensPaginacao.push(anterior + 1);
                    else if (i - anterior !== 1) itensPaginacao.push('...');
                }
                itensPaginacao.push(i);
                anterior = i;
            }

            htmlPaginacao = `
            <div style="display:flex; justify-content:center; align-items:center; gap:8px; margin-top:15px; margin-bottom:20px;">
                <button onclick="if(window.paginaAtualMateriais > 1) window.irParaPaginaMateriais(${window.paginaAtualMateriais - 1})" 
                        style="width:40px; height:40px; border-radius:10px; border:1px solid #e2e8f0; background:white; cursor:${window.paginaAtualMateriais === 1 ? 'not-allowed' : 'pointer'}; opacity:${window.paginaAtualMateriais === 1 ? '0.5' : '1'}; display:flex; align-items:center; justify-content:center;">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#64748b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>
                </button>
                ${itensPaginacao.map(i => {
                    if (i === '...') return `<span style="color:#94a3b8; width:30px; text-align:center; font-weight:700;">...</span>`;
                    const ativa = i === window.paginaAtualMateriais;
                    return `<button onclick="window.irParaPaginaMateriais(${i})" style="width:40px; height:40px; border-radius:10px; border:1px solid ${ativa ? '#003058' : '#e2e8f0'}; background:${ativa ? '#003058' : 'white'}; color:${ativa ? 'white' : '#64748b'}; font-weight:700; cursor:pointer; display:flex; align-items:center; justify-content:center; transition:all .2s;">${i}</button>`;
                }).join('')}
                <button onclick="if(window.paginaAtualMateriais < ${totalPaginas}) window.irParaPaginaMateriais(${window.paginaAtualMateriais + 1})" 
                        style="width:40px; height:40px; border-radius:10px; border:1px solid #e2e8f0; background:white; cursor:${window.paginaAtualMateriais === totalPaginas ? 'not-allowed' : 'pointer'}; opacity:${window.paginaAtualMateriais === totalPaginas ? '0.5' : '1'}; display:flex; align-items:center; justify-content:center;">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#64748b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>
                </button>
            </div>`;
        }

        container.innerHTML = `<div style="min-height: 245px;">${htmlCards}</div>${htmlPaginacao}`;
    };

    // --- SINCRONIZAÇÃO EM TEMPO REAL ---
    const sincronizarMateriais = () => {
        // Remove listener anterior se existir para evitar duplicidade e garantir atualização
        if (window.unsubscribeMateriaisProf) {
            window.unsubscribeMateriaisProf();
            window.unsubscribeMateriaisProf = null;
        }

        const q = query(collection(db, "materialdeapoioprofessorclm"), where("professorId", "==", userLogado.uid));
        window.unsubscribeMateriaisProf = onSnapshot(q, (snap) => {
            window.cacheMateriaisProfessor = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            window.cacheMateriaisProfessor.sort((a, b) => {
                const dataA = a.dataEnvio?.seconds || 0;
                const dataB = b.dataEnvio?.seconds || 0;
                return dataB - dataA;
            });
            window.renderizarListaMateriais();
        }, (error) => {
            console.error("Erro no Snapshot:", error);
            const container = document.getElementById('lista-materiais-dados');
            if(container) container.innerHTML = `<p style="text-align:center; color:#ef4444; padding:20px;">Erro ao carregar arquivos.</p>`;
        });
    };

    // --- CARREGAR TURMAS E PILLS ---
    const inicializarTurmas = async () => {
        const divPills = document.getElementById('turma-pills-material');
        const selectFiltro = document.getElementById('filtro-material-semestre');
        if (!divPills) return;

        // Sempre inicia a sincronização de materiais independente do cache de turmas
        sincronizarMateriais();

        if (window.cacheTurmasProfessor) {
            renderizarPills(window.cacheTurmasProfessor, divPills, selectFiltro);
            return;
        }

        try {
            const q = query(collection(db, "turmas"), where("professorResponsavelId", "==", userLogado.uid));
            const snap = await getDocs(q);
            const mapaUnico = new Map();
            
            snap.forEach(d => {
                const data = d.data();
                if (data.semestre) {
                    const semNome = data.semestre.trim().toUpperCase();
                    mapaUnico.set(semNome, { semestre: semNome, senha: data.senha });
                }
            });

            const turmasLimpas = Array.from(mapaUnico.values());
            turmasLimpas.sort((a, b) => {
                const getVal = (s) => s.toLowerCase().includes('inter') ? 99 : (parseInt(s.replace(/\D/g,'')) || 0);
                return getVal(a.semestre) - getVal(b.semestre);
            });

            window.cacheTurmasProfessor = turmasLimpas;
            renderizarPills(turmasLimpas, divPills, selectFiltro);
        } catch (e) { 
            console.error("Erro ao carregar turmas:", e); 
        }
    };

    const renderizarPills = (turmas, divPills, selectFiltro) => {
        divPills.innerHTML = '';
        selectFiltro.innerHTML = '<option value="todos">TODOS OS SEMESTRES</option>';
        turmas.forEach((t, idx) => {
            const btn = document.createElement('button');
            btn.className = 'btn-turma-pill' + (idx === 0 ? ' active' : '');
            btn.innerText = t.semestre.toUpperCase();
            btn.dataset.nome = t.semestre;
            btn.dataset.senha = t.senha;
            btn.onclick = function() {
                divPills.querySelectorAll('button').forEach(b => b.classList.remove('active'));
                this.classList.add('active');
            };
            divPills.appendChild(btn);
            const opt = document.createElement('option');
            opt.value = t.semestre;
            opt.innerText = t.semestre.toUpperCase();
            selectFiltro.appendChild(opt);
        });
    };

    setTimeout(inicializarTurmas, 100);

    return `
    <style>
        .card-material { background: #fff; border-radius: 20px; padding: 25px; border: 1px solid #e2e8f0; box-shadow: 0 10px 15px -3px rgba(0,0,0,0.05); margin-bottom: 30px; }
        .label-sutil { font-size: 10px; font-weight: 800; color: #94a3b8; text-transform: uppercase; display: block; margin-bottom: 5px; }
        .input-p4f { width: 100%; padding: 12px; border: 1px solid #e2e8f0; border-radius: 10px; background: #f8fafc; font-size: 14px; box-sizing: border-box; outline: none; transition: 0.2s; }
        .btn-turma-pill { padding: 6px 15px; border: 1px solid #e2e8f0; background: #fff; border-radius: 20px; cursor: pointer; font-size: 11px; font-weight: 700; margin-right: 8px; white-space: nowrap; transition: 0.2s; }
        .btn-turma-pill.active { background: #003058; color: #fff; border-color: #003058; }
        @keyframes p4fFadeIn { from { opacity: 0; transform: scale(0.95); } to { opacity: 1; transform: scale(1); } }
        
        /* Modal Estilo Gramática */
        .modal-p4f { position:fixed; inset:0; background:rgba(0,48,88,0.4); backdrop-filter:blur(4px); display:none; justify-content:center; align-items:center; z-index:9999; padding:20px; }
        .modal-p4f-content { background:#fff; width:100%; max-width:450px; border-radius:20px; padding:25px; position:relative; text-align:center; box-shadow: 0 20px 25px -5px rgba(0,0,0,0.1); }
        .btn-modal-action { background:#003058; color:#fff; border:none; padding:12px; width:100%; border-radius:10px; font-weight:700; cursor:pointer; margin-top:10px; transition: 0.2s; }
    </style>

    <div id="modal-confirm-material" class="modal-p4f">
        <div class="modal-p4f-content">
            <h3 style="color:#003058; font-weight:800; margin-bottom:10px;">Excluir Material?</h3>
            <p style="color:#64748b; font-size:14px; margin-bottom:20px;">Você tem certeza que deseja apagar este arquivo permanentemente?</p>
            <div style="display:flex; gap:10px;">
                <button class="btn-modal-action" style="background:#ef4444" onclick="window.pendingMaterialAction()">SIM, EXCLUIR</button>
                <button class="btn-modal-action" style="background:#f1f5f9; color:#64748b" onclick="this.closest('.modal-p4f').style.display='none'">NÃO</button>
            </div>
        </div>
    </div>

    <div id="toastMaterialCriado" style="position:fixed; top:25px; right:25px; background:#003058; color:white; padding:14px 22px; border-radius:14px; font-weight:800; font-size:0.9rem; box-shadow:0 10px 20px rgba(0,0,0,0.15); opacity:0; transform:translateY(-20px); transition:transform 0.3s ease-out, opacity 0.3s; z-index:99999; pointer-events:none;">
      <i class="fa-solid fa-circle-check" style="margin-right:8px; color:#ffffff;"></i> Material publicado com sucesso!
    </div>

    <div style="padding: 20px; font-family: 'Inter', sans-serif;">
        <div style="margin-bottom: 25px;">
            <h1 style="color:#003058; font-weight:800; margin:0; font-size: 24px;">MATERIAL DE APOIO</h1>
        </div>
        <div class="card-material">
            <label class="label-sutil">Selecione o Semestre:</label>
            <div id="turma-pills-material" style="display:flex; overflow-x:auto; margin-bottom:20px; padding-bottom:5px;"></div>
            <div style="display:grid; grid-template-columns: 1fr 1fr 1.2fr auto; gap:12px; align-items: flex-end;">
                <div>
                    <label class="label-sutil">Título</label>
                    <input type="text" id="titulo-material" class="input-p4f" placeholder="Ex: Artigo de Estudo" autocomplete="off">
                </div>
                <div>
                    <label class="label-sutil">Tipo de Material</label>
                    <select id="tipo-upload-material" class="input-p4f" onchange="document.getElementById('container-arquivo').style.display = this.value === 'file' ? 'block' : 'none'; document.getElementById('container-link').style.display = this.value === 'link' ? 'block' : 'none';">
                        <option value="file">ARQUIVO (PDF/DOC)</option>
                        <option value="link">LINK (SITE/URL)</option>
                    </select>
                </div>
                <div id="container-arquivo">
                    <label class="label-sutil">Selecionar Arquivo</label>
                    <input type="file" id="input-arquivo-material" class="input-p4f">
                </div>
                <div id="container-link" style="display:none;">
                    <label class="label-sutil">Colar Link (URL)</label>
                    <input type="url" id="input-link-material" class="input-p4f" placeholder="https://exemplo.com">
                </div>
                <button id="btn-upload-material" onclick="window.handleMaterialUpload()" style="height:45px; padding:0 25px; background:#003058; color:white; border:none; border-radius:10px; font-weight:700; cursor:pointer; transition: 0.3s;">
                    <i class="fa-solid fa-paper-plane" style="margin-right: 8px;"></i> PUBLICAR
                </button>
            </div>
        </div>
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:15px; padding: 0 5px;">
            <h2 style="color:#003058; font-size:18px; font-weight:800;">Meus Materiais Publicados</h2>
            <select id="filtro-material-semestre" onchange="window.paginaAtualMateriais=1; window.renderizarListaMateriais()" style="padding:8px 15px; border-radius:8px; border:1px solid #e2e8f0; font-size:11px; font-weight:700; color:#003058; background:white; outline: none;">
                <option value="todos">TODOS OS SEMESTRES</option>
            </select>
        </div>
        <div id="lista-materiais-dados" style="animation: p4fFadeIn 0.4s ease;">
             <p style="text-align:center; padding:20px; color:#64748b;">Buscando arquivos...</p>
        </div>
    </div>`;
});