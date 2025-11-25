// ========== 全局变量 ==========
let uploadedImage = null;
let currentImageFile = null;
let splitResults = [];

// DOM 元素
const uploadArea = document.getElementById('uploadArea');
const fileInput = document.getElementById('fileInput');
const imageInfo = document.getElementById('imageInfo');
const uploadedImageEl = document.getElementById('uploadedImage');
const fileName = document.getElementById('fileName');
const imageDimensions = document.getElementById('imageDimensions');
const controlsSection = document.getElementById('controlsSection');
const previewSection = document.getElementById('previewSection');
const resultSection = document.getElementById('resultSection');
const rowsInput = document.getElementById('rowsInput');
const colsInput = document.getElementById('colsInput');
const totalPieces = document.getElementById('totalPieces');
const previewCanvas = document.getElementById('previewCanvas');
const splitButton = document.getElementById('splitButton');
const downloadButton = document.getElementById('downloadButton');
const resultGrid = document.getElementById('resultGrid');
const loading = document.getElementById('loading');
const message = document.getElementById('message');

// ========== 1. 图片上传模块 ==========

// 文件选择上传
fileInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file && file.type.startsWith('image/')) {
        handleImageUpload(file);
    } else {
        showMessage('请选择有效的图片文件', 'error');
    }
});

// 拖拽上传
uploadArea.addEventListener('dragover', (e) => {
    e.preventDefault();
    uploadArea.classList.add('drag-over');
});

uploadArea.addEventListener('dragleave', () => {
    uploadArea.classList.remove('drag-over');
});

uploadArea.addEventListener('drop', (e) => {
    e.preventDefault();
    uploadArea.classList.remove('drag-over');
    
    const file = e.dataTransfer.files[0];
    if (file && file.type.startsWith('image/')) {
        handleImageUpload(file);
    } else {
        showMessage('请拖拽有效的图片文件', 'error');
    }
});

// 粘贴上传
document.addEventListener('paste', (e) => {
    const items = e.clipboardData.items;
    for (let item of items) {
        if (item.type.startsWith('image/')) {
            const file = item.getAsFile();
            handleImageUpload(file);
            break;
        }
    }
});

// ========== 2. 图片处理模块 ==========

function handleImageUpload(file) {
    currentImageFile = file;
    const reader = new FileReader();
    
    reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
            uploadedImage = img;
            
            // 显示图片信息
            uploadedImageEl.src = e.target.result;
            fileName.textContent = file.name;
            imageDimensions.textContent = `${img.width} × ${img.height} px`;
            
            // 隐藏上传区，显示图片信息
            uploadArea.style.display = 'none';
            imageInfo.style.display = 'flex';
            
            // 显示控制和预览区域
            controlsSection.style.display = 'block';
            previewSection.style.display = 'block';
            resultSection.style.display = 'none';
            
            // 初始化预览
            updatePreview();
            
            showMessage('图片上传成功！', 'success');
        };
        img.src = e.target.result;
    };
    
    reader.readAsDataURL(file);
}

// ========== 3. 实时预览模块 ==========

function updatePreview() {
    if (!uploadedImage) return;
    
    const rows = parseInt(rowsInput.value) || 1;
    const cols = parseInt(colsInput.value) || 1;
    
    // 更新总图片数
    totalPieces.textContent = rows * cols;
    
    const canvas = previewCanvas;
    const ctx = canvas.getContext('2d');
    
    // 设置 canvas 尺寸
    const maxWidth = previewCanvas.parentElement.clientWidth - 40;
    const maxHeight = 500;
    let scale = Math.min(maxWidth / uploadedImage.width, maxHeight / uploadedImage.height, 1);
    
    canvas.width = uploadedImage.width * scale;
    canvas.height = uploadedImage.height * scale;
    
    // 绘制图片
    ctx.drawImage(uploadedImage, 0, 0, canvas.width, canvas.height);
    
    // 绘制分割网格线
    ctx.strokeStyle = '#6366f1';
    ctx.lineWidth = 2;
    
    const pieceWidth = canvas.width / cols;
    const pieceHeight = canvas.height / rows;
    
    // 绘制竖线
    for (let i = 1; i < cols; i++) {
        ctx.beginPath();
        ctx.moveTo(i * pieceWidth, 0);
        ctx.lineTo(i * pieceWidth, canvas.height);
        ctx.stroke();
    }
    
    // 绘制横线
    for (let i = 1; i < rows; i++) {
        ctx.beginPath();
        ctx.moveTo(0, i * pieceHeight);
        ctx.lineTo(canvas.width, i * pieceHeight);
        ctx.stroke();
    }
}

// 监听参数变化
rowsInput.addEventListener('input', updatePreview);
colsInput.addEventListener('input', updatePreview);

// ========== 4. 图片分割模块 ==========

splitButton.addEventListener('click', async () => {
    if (!uploadedImage) {
        showMessage('请先上传图片', 'error');
        return;
    }
    
    const rows = parseInt(rowsInput.value);
    const cols = parseInt(colsInput.value);
    
    if (rows < 1 || cols < 1 || rows > 20 || cols > 20) {
        showMessage('行数和列数必须在 1-20 之间', 'error');
        return;
    }
    
    showLoading(true);
    
    try {
        splitResults = [];
        const pieceWidth = uploadedImage.width / cols;
        const pieceHeight = uploadedImage.height / rows;
        
        let count = 1;
        
        // 从上到下，从左到右遍历
        for (let row = 0; row < rows; row++) {
            for (let col = 0; col < cols; col++) {
                const canvas = document.createElement('canvas');
                canvas.width = pieceWidth;
                canvas.height = pieceHeight;
                const ctx = canvas.getContext('2d');
                
                // 提取图片块
                ctx.drawImage(
                    uploadedImage,
                    col * pieceWidth, row * pieceHeight, pieceWidth, pieceHeight,
                    0, 0, pieceWidth, pieceHeight
                );
                
                // 转换为 Blob
                const blob = await new Promise(resolve => {
                    canvas.toBlob(resolve, 'image/png');
                });
                
                // 存储结果
                const fileName = `${count}_${row + 1}_${col + 1}.png`;
                splitResults.push({
                    blob,
                    fileName,
                    dataUrl: canvas.toDataURL('image/png'),
                    row: row + 1,
                    col: col + 1,
                    count
                });
                
                count++;
            }
        }
        
        // 显示结果
        displayResults();
        showMessage('分割完成！', 'success');
        
    } catch (error) {
        console.error('分割失败:', error);
        showMessage('分割失败，请重试', 'error');
    } finally {
        showLoading(false);
    }
});

// ========== 5. 结果展示模块 ==========

function displayResults() {
    resultGrid.innerHTML = '';
    
    splitResults.forEach(item => {
        const div = document.createElement('div');
        div.className = 'result-item';
        
        const img = document.createElement('img');
        img.src = item.dataUrl;
        img.alt = item.fileName;
        
        const label = document.createElement('div');
        label.className = 'item-label';
        label.textContent = item.fileName;
        
        div.appendChild(img);
        div.appendChild(label);
        resultGrid.appendChild(div);
    });
    
    resultSection.style.display = 'block';
    resultSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ========== 6. ZIP 打包下载模块 ==========

downloadButton.addEventListener('click', async () => {
    if (splitResults.length === 0) {
        showMessage('没有可下载的图片', 'error');
        return;
    }
    
    showLoading(true);
    
    try {
        const zip = new JSZip();
        
        // 添加所有图片到 ZIP
        splitResults.forEach(item => {
            zip.file(item.fileName, item.blob);
        });
        
        // 生成 ZIP
        const zipBlob = await zip.generateAsync({ type: 'blob' });
        
        // 创建下载链接
        const url = URL.createObjectURL(zipBlob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `split_images_${Date.now()}.zip`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        
        showMessage('下载成功！', 'success');
        
    } catch (error) {
        console.error('打包失败:', error);
        showMessage('打包失败，请重试', 'error');
    } finally {
        showLoading(false);
    }
});

// ========== 7. 辅助函数 ==========

function showLoading(show) {
    loading.style.display = show ? 'flex' : 'none';
}

function showMessage(text, type = 'success') {
    message.textContent = text;
    message.className = `message ${type}`;
    message.style.display = 'block';
    
    setTimeout(() => {
        message.style.display = 'none';
    }, 3000);
}

// 初始化
console.log('图片分割工具已加载');
