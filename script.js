// ========== 全局变量 ==========
let uploadedImage = null;
let currentImageFile = null;
let splitResults = [];

// v2.0 新增状态变量
let gridState = {
    rows: 2,
    cols: 2,
    rowPositions: [], // 存储每条横线的 Y 坐标 (0-1 之间的比例)
    colPositions: [], // 存储每条竖线的 X 坐标 (0-1 之间的比例)
    isDragging: false,
    dragType: null, // 'row', 'col', 'all'
    dragIndex: -1,
    dragStart: { x: 0, y: 0 },
    hoverType: null, // 'row', 'col', 'all'
    hoverIndex: -1
};

let bgRemoveState = {
    isActive: false, // 是否处于吸色模式
    transparentColors: [], // 已选中的透明色 [{r,g,b}, ...]
    tolerance: 5, // 容差 0-100 (v2.0 默认改为 5)
    removeMode: 'contiguous' // 'global' | 'contiguous' (v2.0 默认只用 contiguous)
};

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

// v2.0 新增 DOM
const pipetteBtn = document.getElementById('pipetteBtn');
const toleranceControl = document.getElementById('toleranceControl');
const toleranceRange = document.getElementById('toleranceRange');
const toleranceNumber = document.getElementById('toleranceNumber');
const resetBgBtn = document.getElementById('resetBgBtn');
const resetGridBtn = document.getElementById('resetGridBtn');

// ========== 1. 图片上传模块 ==========

fileInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file && file.type.startsWith('image/')) handleImageUpload(file);
});

uploadArea.addEventListener('dragover', (e) => {
    e.preventDefault();
    uploadArea.classList.add('drag-over');
});

uploadArea.addEventListener('dragleave', () => uploadArea.classList.remove('drag-over'));

uploadArea.addEventListener('drop', (e) => {
    e.preventDefault();
    uploadArea.classList.remove('drag-over');
    const file = e.dataTransfer.files[0];
    if (file && file.type.startsWith('image/')) handleImageUpload(file);
});

document.addEventListener('paste', (e) => {
    const items = e.clipboardData.items;
    for (let item of items) {
        if (item.type.startsWith('image/')) {
            handleImageUpload(item.getAsFile());
            break;
        }
    }
});

function handleImageUpload(file) {
    currentImageFile = file;
    const reader = new FileReader();

    reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
            uploadedImage = img;

            // 重置状态
            bgRemoveState.transparentColors = [];
            resetGridState();

            // UI 更新
            uploadedImageEl.src = e.target.result;
            fileName.textContent = file.name;
            imageDimensions.textContent = `${img.width} × ${img.height} px`;

            uploadArea.style.display = 'none';
            imageInfo.style.display = 'flex';
            controlsSection.style.display = 'block';
            previewSection.style.display = 'block';
            resultSection.style.display = 'none';

            updatePreview();
            showMessage('图片上传成功！', 'success');
        };
        img.src = e.target.result;
    };
    reader.readAsDataURL(file);
}

// ========== 2. 交互式网格模块 (v2.0 核心) ==========

function resetGridState() {
    const rows = parseInt(rowsInput.value) || 2;
    const cols = parseInt(colsInput.value) || 2;

    gridState.rows = rows;
    gridState.cols = cols;

    // 初始化均匀分布的分割线 (0-1 比例)
    gridState.rowPositions = [];
    for (let i = 1; i < rows; i++) gridState.rowPositions.push(i / rows);

    gridState.colPositions = [];
    for (let i = 1; i < cols; i++) gridState.colPositions.push(i / cols);

    totalPieces.textContent = rows * cols;
}

// 监听行列输入
rowsInput.addEventListener('input', () => { resetGridState(); updatePreview(); });
colsInput.addEventListener('input', () => { resetGridState(); updatePreview(); });
resetGridBtn.addEventListener('click', () => { resetGridState(); updatePreview(); });

// Canvas 交互事件
previewCanvas.addEventListener('mousemove', handleCanvasMouseMove);
previewCanvas.addEventListener('mousedown', handleCanvasMouseDown);
document.addEventListener('mouseup', handleCanvasMouseUp);

function getCanvasCoordinates(e) {
    const rect = previewCanvas.getBoundingClientRect();
    const scaleX = previewCanvas.width / rect.width;
    const scaleY = previewCanvas.height / rect.height;
    return {
        x: (e.clientX - rect.left) * scaleX,
        y: (e.clientY - rect.top) * scaleY
    };
}

function handleCanvasMouseMove(e) {
    if (bgRemoveState.isActive) {
        previewCanvas.classList.remove('cursor-row-resize', 'cursor-col-resize', 'cursor-move');
        previewCanvas.classList.add('cursor-crosshair');
        return;
    }

    const { x, y } = getCanvasCoordinates(e);
    const w = previewCanvas.width;
    const h = previewCanvas.height;
    const threshold = 10; // 鼠标吸附阈值 (px)

    if (gridState.isDragging) {
        // 拖拽逻辑
        handleGridDrag(x, y, w, h);
    } else {
        // 悬停检测逻辑
        detectHover(x, y, w, h, threshold);
    }
}

function detectHover(x, y, w, h, threshold) {
    gridState.hoverType = null;
    gridState.hoverIndex = -1;
    previewCanvas.className = ''; // 清除光标

    // 检查横线
    for (let i = 0; i < gridState.rowPositions.length; i++) {
        const lineY = gridState.rowPositions[i] * h;
        if (Math.abs(y - lineY) < threshold) {
            gridState.hoverType = 'row';
            gridState.hoverIndex = i;
            previewCanvas.classList.add('cursor-row-resize');
            return;
        }
    }

    // 检查竖线
    for (let i = 0; i < gridState.colPositions.length; i++) {
        const lineX = gridState.colPositions[i] * w;
        if (Math.abs(x - lineX) < threshold) {
            gridState.hoverType = 'col';
            gridState.hoverIndex = i;
            previewCanvas.classList.add('cursor-col-resize');
            return;
        }
    }

    // 检查是否在网格交叉点附近（可选：整体拖拽）
    // 这里简化为：按住 Shift 键时显示移动光标
    if (e.shiftKey) {
        previewCanvas.classList.add('cursor-move');
    }
}

function handleCanvasMouseDown(e) {
    if (bgRemoveState.isActive) {
        handleColorPick(e);
        return;
    }

    if (gridState.hoverType) {
        gridState.isDragging = true;
        gridState.dragType = gridState.hoverType;
        gridState.dragIndex = gridState.hoverIndex;
    }
}

function handleCanvasMouseUp() {
    gridState.isDragging = false;
    gridState.dragType = null;
    gridState.dragIndex = -1;
}

function handleGridDrag(x, y, w, h) {
    // 将坐标转换为 0-1 比例
    const xRatio = Math.max(0, Math.min(1, x / w));
    const yRatio = Math.max(0, Math.min(1, y / h));

    if (gridState.dragType === 'row') {
        // 限制范围：不能超过上一条或下一条线
        const prevLimit = gridState.dragIndex > 0 ? gridState.rowPositions[gridState.dragIndex - 1] : 0;
        const nextLimit = gridState.dragIndex < gridState.rowPositions.length - 1 ? gridState.rowPositions[gridState.dragIndex + 1] : 1;

        // 增加一点缓冲，防止重叠
        const buffer = 0.02;
        if (yRatio > prevLimit + buffer && yRatio < nextLimit - buffer) {
            gridState.rowPositions[gridState.dragIndex] = yRatio;
            updatePreview();
        }
    } else if (gridState.dragType === 'col') {
        const prevLimit = gridState.dragIndex > 0 ? gridState.colPositions[gridState.dragIndex - 1] : 0;
        const nextLimit = gridState.dragIndex < gridState.colPositions.length - 1 ? gridState.colPositions[gridState.dragIndex + 1] : 1;

        const buffer = 0.02;
        if (xRatio > prevLimit + buffer && xRatio < nextLimit - buffer) {
            gridState.colPositions[gridState.dragIndex] = xRatio;
            updatePreview();
        }
    }
}

// ========== 3. 智能去背景模块 (v2.0 新增) ==========

pipetteBtn.addEventListener('click', () => {
    bgRemoveState.isActive = !bgRemoveState.isActive;

    if (bgRemoveState.isActive) {
        pipetteBtn.classList.add('active');
        toleranceControl.style.display = 'flex';
        resetBgBtn.style.display = 'block';
        previewCanvas.classList.add('cursor-crosshair');
        showMessage('请点击图片上的背景色进行去除');
    } else {
        pipetteBtn.classList.remove('active');
        previewCanvas.classList.remove('cursor-crosshair');
    }
});

// 容差控制双向绑定
function updateTolerance(value) {
    const val = Math.max(0, Math.min(100, parseInt(value) || 0));
    bgRemoveState.tolerance = val;
    toleranceRange.value = val;
    toleranceNumber.value = val;

    if (bgRemoveState.transparentColors.length > 0) {
        updatePreview(); // 实时更新容差效果
    }
}

toleranceRange.addEventListener('input', (e) => updateTolerance(e.target.value));
toleranceNumber.addEventListener('input', (e) => updateTolerance(e.target.value));

resetBgBtn.addEventListener('click', () => {
    bgRemoveState.transparentColors = [];
    updatePreview();
});

function handleColorPick(e) {
    const { x, y } = getCanvasCoordinates(e);
    const ctx = previewCanvas.getContext('2d');
    const pixel = ctx.getImageData(x, y, 1, 1).data;

    const color = { r: pixel[0], g: pixel[1], b: pixel[2] };

    // 泛洪填充算法 (Flood Fill)
    // 注意：我们不直接修改原图，而是记录点击位置和颜色
    // 每次渲染时，基于原图重新计算
    bgRemoveState.transparentColors.push({
        color: color,
        x: Math.floor(x),
        y: Math.floor(y) // 记录种子点
    });

    updatePreview();
}

// 颜色距离计算 (欧几里得距离)
function colorDistance(c1, c2) {
    return Math.sqrt(
        Math.pow(c1.r - c2.r, 2) +
        Math.pow(c1.g - c2.g, 2) +
        Math.pow(c1.b - c2.b, 2)
    );
}

// 泛洪填充处理 (返回处理后的 ImageData)
function applyFloodFill(ctx, width, height) {
    const imageData = ctx.getImageData(0, 0, width, height);
    const data = imageData.data;
    const visited = new Uint8Array(width * height); // 标记已访问像素

    // 容差阈值转换 (0-100 -> 0-441)
    const maxDist = Math.sqrt(255 * 255 * 3);
    const threshold = (bgRemoveState.tolerance / 100) * maxDist;

    bgRemoveState.transparentColors.forEach(seed => {
        const stack = [[seed.x, seed.y]];
        const targetColor = seed.color;

        while (stack.length > 0) {
            const [x, y] = stack.pop();
            const idx = (y * width + x) * 4;

            if (x < 0 || x >= width || y < 0 || y >= height) continue;
            if (visited[y * width + x]) continue;

            const currentColor = { r: data[idx], g: data[idx + 1], b: data[idx + 2] };
            const dist = colorDistance(currentColor, targetColor);

            if (dist <= threshold) {
                // 设为透明
                data[idx + 3] = 0;
                visited[y * width + x] = 1;

                // 添加邻居
                stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
            }
        }
    });

    return imageData;
}

// ========== 4. 渲染与分割模块 ==========

function updatePreview() {
    if (!uploadedImage) return;

    const canvas = previewCanvas;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    // 适配 Canvas 尺寸
    const maxWidth = previewCanvas.parentElement.clientWidth - 40;
    const maxHeight = 600;
    let scale = Math.min(maxWidth / uploadedImage.width, maxHeight / uploadedImage.height, 1);

    canvas.width = uploadedImage.width * scale;
    canvas.height = uploadedImage.height * scale;

    // 1. 绘制原图
    ctx.drawImage(uploadedImage, 0, 0, canvas.width, canvas.height);

    // 2. 应用去背景 (如果有)
    if (bgRemoveState.transparentColors.length > 0) {
        const processedImageData = applyFloodFill(ctx, canvas.width, canvas.height);
        ctx.putImageData(processedImageData, 0, 0);
    }

    // 3. 绘制网格线
    drawGrid(ctx, canvas.width, canvas.height);
}

function drawGrid(ctx, w, h) {
    ctx.strokeStyle = '#ef4444'; // 红色分割线
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 3]); // 虚线效果

    // 绘制横线
    gridState.rowPositions.forEach(pos => {
        const y = pos * h;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
    });

    // 绘制竖线
    gridState.colPositions.forEach(pos => {
        const x = pos * w;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
    });

    ctx.setLineDash([]); // 重置虚线
}

// 执行分割
splitButton.addEventListener('click', async () => {
    if (!uploadedImage) return;
    showLoading(true);

    try {
        splitResults = [];

        // 准备一个临时的离屏 Canvas 用于处理原图尺寸
        const tempCanvas = document.createElement('canvas');
        tempCanvas.width = uploadedImage.width;
        tempCanvas.height = uploadedImage.height;
        const ctx = tempCanvas.getContext('2d');

        // 1. 绘制原图
        ctx.drawImage(uploadedImage, 0, 0);

        // 2. 应用去背景 (在原图尺寸上)
        if (bgRemoveState.transparentColors.length > 0) {
            // 需要缩放种子点坐标到原图尺寸
            const scaleX = uploadedImage.width / previewCanvas.width;
            const scaleY = uploadedImage.height / previewCanvas.height;

            // 临时调整种子点坐标
            const originalSeeds = JSON.parse(JSON.stringify(bgRemoveState.transparentColors));
            bgRemoveState.transparentColors.forEach(s => {
                s.x = Math.floor(s.x * scaleX);
                s.y = Math.floor(s.y * scaleY);
            });

            const processedData = applyFloodFill(ctx, tempCanvas.width, tempCanvas.height);
            ctx.putImageData(processedData, 0, 0);

            // 恢复种子点 (为了预览)
            bgRemoveState.transparentColors = originalSeeds;
        }

        // 3. 计算分割坐标 (基于比例)
        const rowCoords = [0, ...gridState.rowPositions.map(p => p * uploadedImage.height), uploadedImage.height];
        const colCoords = [0, ...gridState.colPositions.map(p => p * uploadedImage.width), uploadedImage.width];

        let count = 1;

        for (let r = 0; r < rowCoords.length - 1; r++) {
            for (let c = 0; c < colCoords.length - 1; c++) {
                const x = colCoords[c];
                const y = rowCoords[r];
                const w = colCoords[c + 1] - x;
                const h = rowCoords[r + 1] - y;

                if (w <= 0 || h <= 0) continue;

                const pieceCanvas = document.createElement('canvas');
                pieceCanvas.width = w;
                pieceCanvas.height = h;
                pieceCanvas.getContext('2d').drawImage(tempCanvas, x, y, w, h, 0, 0, w, h);

                const blob = await new Promise(resolve => pieceCanvas.toBlob(resolve, 'image/png'));

                splitResults.push({
                    blob,
                    fileName: `${count}_${r + 1}_${c + 1}.png`,
                    dataUrl: pieceCanvas.toDataURL('image/png')
                });
                count++;
            }
        }

        displayResults();
        showMessage('分割完成！', 'success');

    } catch (error) {
        console.error(error);
        showMessage('分割失败', 'error');
    } finally {
        showLoading(false);
    }
});

// ========== 5. 结果展示与下载 ==========

function displayResults() {
    resultGrid.innerHTML = '';
    splitResults.forEach(item => {
        const div = document.createElement('div');
        div.className = 'result-item';
        div.innerHTML = `<img src="${item.dataUrl}"><div class="item-label">${item.fileName}</div>`;
        resultGrid.appendChild(div);
    });
    resultSection.style.display = 'block';
    resultSection.scrollIntoView({ behavior: 'smooth' });
}

downloadButton.addEventListener('click', async () => {
    if (splitResults.length === 0) return;
    showLoading(true);
    const zip = new JSZip();
    splitResults.forEach(item => zip.file(item.fileName, item.blob));
    const content = await zip.generateAsync({ type: 'blob' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(content);
    link.download = `split_images_${Date.now()}.zip`;
    link.click();
    showLoading(false);
});

// 辅助函数
function showLoading(show) { loading.style.display = show ? 'flex' : 'none'; }
function showMessage(text, type = 'success') {
    message.textContent = text;
    message.className = `message ${type}`;
    message.style.display = 'block';
    setTimeout(() => message.style.display = 'none', 3000);
}

console.log('图片分割工具 v2.0 已加载');
