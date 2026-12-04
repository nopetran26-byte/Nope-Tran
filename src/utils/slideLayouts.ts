import {
  Slide,
  SlideElement,
  SlideElementType,
  SlideLayoutType,
  SlideTheme,
} from '../types/presentation';

export const CANVAS_WIDTH = 960;
export const CANVAS_HEIGHT = 540;

export function createId(prefix = 'el'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

export const LAYOUT_OPTIONS: {
  id: SlideLayoutType;
  label: string;
  description: string;
}[] = [
  { id: 'cover', label: 'Trang bìa', description: 'Tiêu đề lớn & mô tả trung tâm' },
  { id: 'hero-image', label: 'Ảnh bìa toàn cảnh', description: 'Ảnh nền tràn khung & chữ nổi bật' },
  { id: 'image-left', label: 'Ảnh trái · Nội dung phải', description: 'Hình ảnh bên trái, luận điểm bên phải' },
  { id: 'image-right', label: 'Nội dung trái · Ảnh phải', description: 'Luận điểm bên trái, hình ảnh bên phải' },
  { id: 'media-cards', label: '3 thẻ kèm ảnh', description: 'Ba cột kết hợp ảnh & mô tả' },
  { id: 'split', label: 'Chia đôi 2 cột', description: 'Nội dung trái & hình ảnh phải' },
  { id: 'cards', label: 'Lưới 3 thẻ', description: 'Trình bày 3 ý chính song song' },
  { id: 'metrics', label: 'Chỉ số KPI', description: 'Nổi bật số liệu định lượng' },
  { id: 'chart', label: 'Biểu đồ dữ liệu', description: 'Phân tích số liệu bằng biểu đồ' },
  { id: 'timeline', label: 'Lộ trình 4 bước', description: 'Tiến độ giai đoạn theo trục ngang' },
  { id: 'comparison', label: 'So sánh 2 phương án', description: 'Đối chiếu 2 cột rõ ràng' },
  { id: 'bullets', label: 'Danh sách ý', description: 'Tiêu đề & gạch đầu dòng rõ ràng' },
  { id: 'quote', label: 'Trích dẫn', description: 'Câu nhấn mạnh ấn tượng' },
  { id: 'blank', label: 'Slide trống', description: 'Tự do sắp xếp từ đầu' },
];

function withDefaultMotion(slide: Slide): Slide {
  return {
    ...slide,
    transition: slide.transition ?? 'slide',
    elements: slide.elements.map((el, idx) => {
      if (el.animation) return el;
      const animation =
        el.type === 'image'
          ? 'float'
          : el.type === 'card' || el.type === 'metric' || el.type === 'chart'
          ? 'zoom-in'
          : el.type === 'shape'
          ? 'fade-in'
          : 'slide-up';
      return {
        ...el,
        animation,
        animationDelay: Number((idx * 0.09).toFixed(2)),
      };
    }),
  };
}

export function createSlideFromLayout(
  layout: SlideLayoutType,
  theme: SlideTheme,
  seedTitle?: string
): Slide {
  const slideId = createId('slide');
  let result: Slide;

  switch (layout) {
    case 'cover':
      result = {
        id: slideId,
        title: seedTitle || 'Tiêu đề bài thuyết trình',
        layout: 'cover',
        speakerNotes: 'Giới thiệu tổng quan chủ đề và mục tiêu buổi thuyết trình.',
        elements: [
          {
            id: createId(),
            type: 'shape',
            x: 64,
            y: 124,
            w: 56,
            h: 4,
            zIndex: 1,
            content: '',
            bgColor: theme.accent,
            borderRadius: 2,
          },
          {
            id: createId(),
            type: 'text',
            x: 64,
            y: 142,
            w: 520,
            h: 32,
            zIndex: 2,
            content: 'BÁO CÁO CHIẾN LƯỢC · 2026',
            fontSize: 13,
            fontWeight: 'semibold',
            textAlign: 'left',
            color: theme.accent,
          },
          {
            id: createId(),
            type: 'heading',
            x: 64,
            y: 172,
            w: 455,
            h: 158,
            zIndex: 3,
            content: seedTitle || 'Định hình tương lai sản phẩm với trải nghiệm thông minh',
            fontSize: 38,
            fontWeight: 'bold',
            textAlign: 'left',
            color: theme.textPrimary,
          },
          {
            id: createId(),
            type: 'text',
            x: 64,
            y: 344,
            w: 445,
            h: 82,
            zIndex: 4,
            content:
              'Tóm tắt tầm nhìn cốt lõi, cơ hội thị trường và lộ trình thực thi bứt phá.',
            fontSize: 17,
            fontWeight: 'normal',
            textAlign: 'left',
            color: theme.textSecondary,
          },
          {
            id: createId(),
            type: 'text',
            x: 64,
            y: 452,
            w: 420,
            h: 28,
            zIndex: 5,
            content: 'Trình bày bởi NOPE Slides Studio',
            fontSize: 13,
            fontWeight: 'medium',
            textAlign: 'left',
            color: theme.textSecondary,
          },
          {
            id: createId(),
            type: 'image',
            x: 544,
            y: 64,
            w: 356,
            h: 412,
            zIndex: 6,
            content: seedTitle || 'Hình ảnh trang bìa hiện đại',
            imageUrl: '/src/assets/images/slide_modern_architecture_1796041559826.jpg',
            borderRadius: 14,
          },
        ],
      };
      break;

    case 'hero-image':
      result = {
        id: slideId,
        title: seedTitle || 'Tầm nhìn đột phá qua hình ảnh',
        layout: 'hero-image',
        speakerNotes: 'Mở đầu ấn tượng với hình ảnh toàn cảnh và thông điệp trọng tâm.',
        elements: [
          {
            id: createId(),
            type: 'image',
            x: 0,
            y: 0,
            w: 960,
            h: 540,
            zIndex: 1,
            content: seedTitle || 'Hình ảnh nền toàn cảnh',
            imageUrl: '/src/assets/images/slide_modern_architecture_1796041559826.jpg',
            borderRadius: 0,
          },
          {
            id: createId(),
            type: 'shape',
            x: 0,
            y: 0,
            w: 960,
            h: 540,
            zIndex: 2,
            content: '',
            bgColor: 'linear-gradient(90deg, rgba(15, 23, 42, 0.84) 0%, rgba(15, 23, 42, 0.54) 58%, rgba(15, 23, 42, 0.25) 100%)',
            borderRadius: 0,
          },
          {
            id: createId(),
            type: 'shape',
            x: 72,
            y: 136,
            w: 64,
            h: 4,
            zIndex: 3,
            content: '',
            bgColor: '#60A5FA',
            borderRadius: 2,
          },
          {
            id: createId(),
            type: 'text',
            x: 72,
            y: 156,
            w: 520,
            h: 28,
            zIndex: 4,
            content: 'CHỦ ĐỀ NỔI BẬT · NOPE SLIDES',
            fontSize: 13,
            fontWeight: 'semibold',
            textAlign: 'left',
            color: '#93C5FD',
          },
          {
            id: createId(),
            type: 'heading',
            x: 72,
            y: 192,
            w: 680,
            h: 148,
            zIndex: 5,
            content: seedTitle || 'Kể câu chuyện thuyết phục bằng hình ảnh toàn cảnh',
            fontSize: 42,
            fontWeight: 'bold',
            textAlign: 'left',
            color: '#FFFFFF',
          },
          {
            id: createId(),
            type: 'text',
            x: 72,
            y: 356,
            w: 600,
            h: 82,
            zIndex: 6,
            content: 'Bố cục Hero Image giữ trọn sức hút thị giác của bức ảnh kèm tiêu đề nổi bật và độ tương phản cao.',
            fontSize: 17,
            fontWeight: 'normal',
            textAlign: 'left',
            color: '#E2E8F0',
          },
        ],
      };
      break;

    case 'image-left':
      result = {
        id: slideId,
        title: seedTitle || 'Hình ảnh minh họa bên trái',
        layout: 'image-left',
        speakerNotes: 'Giới thiệu hình ảnh trực quan bên trái và phân tích các ý chính bên phải.',
        elements: [
          {
            id: createId(),
            type: 'image',
            x: 48,
            y: 56,
            w: 404,
            h: 428,
            zIndex: 1,
            content: 'Hình ảnh minh họa nổi bật bên trái',
            imageUrl: '/src/assets/images/slide_product_hardware_1796041559865.jpg',
            borderRadius: 14,
          },
          {
            id: createId(),
            type: 'text',
            x: 484,
            y: 58,
            w: 416,
            h: 26,
            zIndex: 2,
            content: 'TRỰC QUAN & CÂN ĐỐI',
            fontSize: 12,
            fontWeight: 'semibold',
            textAlign: 'left',
            color: theme.accent,
          },
          {
            id: createId(),
            type: 'heading',
            x: 484,
            y: 90,
            w: 420,
            h: 92,
            zIndex: 3,
            content: seedTitle || 'Khám phá giải pháp qua góc nhìn thực tế',
            fontSize: 30,
            fontWeight: 'bold',
            textAlign: 'left',
            color: theme.textPrimary,
          },
          {
            id: createId(),
            type: 'bullets',
            x: 484,
            y: 204,
            w: 420,
            h: 272,
            zIndex: 4,
            content: 'Điểm nhấn chính',
            items: [
              'Đặt hình ảnh trọng tâm bên trái giúp thu hút ánh nhìn ngay lập tức.',
              'Các luận điểm bên phải ngắn gọn, bổ trợ trực tiếp cho hình ảnh.',
              'Dễ dàng thay ảnh từ máy, dán URL hoặc nhờ NOPE AI cập nhật chú thích.',
            ],
            fontSize: 16,
            fontWeight: 'normal',
            textAlign: 'left',
            color: theme.textSecondary,
          },
        ],
      };
      break;

    case 'image-right':
    case 'split':
      result = {
        id: slideId,
        title: seedTitle || 'Bối cảnh & Giải pháp',
        layout: layout === 'image-right' ? 'image-right' : 'split',
        speakerNotes: 'Phân tích vấn đề thực tế bên trái và minh họa trực quan bên phải.',
        elements: [
          {
            id: createId(),
            type: 'text',
            x: 56,
            y: 54,
            w: 400,
            h: 26,
            zIndex: 1,
            content: 'PHÂN TÍCH CHUYÊN SÂU',
            fontSize: 12,
            fontWeight: 'semibold',
            textAlign: 'left',
            color: theme.accent,
          },
          {
            id: createId(),
            type: 'heading',
            x: 56,
            y: 86,
            w: 420,
            h: 92,
            zIndex: 2,
            content: seedTitle || 'Từ dữ liệu thô đến quyết định tức thì',
            fontSize: 31,
            fontWeight: 'bold',
            textAlign: 'left',
            color: theme.textPrimary,
          },
          {
            id: createId(),
            type: 'bullets',
            x: 56,
            y: 200,
            w: 420,
            h: 276,
            zIndex: 3,
            content: 'Điểm nhấn cốt lõi',
            items: [
              'Tự động chuẩn hóa cấu trúc thông tin chỉ trong vài giây.',
              'Giữ toàn quyền tinh chỉnh bố cục từng thành phần như PowerPoint.',
              'Đồng bộ màu sắc và hình ảnh nhất quán trên toàn bộ bài.',
            ],
            fontSize: 16,
            fontWeight: 'normal',
            textAlign: 'left',
            color: theme.textSecondary,
          },
          {
            id: createId(),
            type: 'image',
            x: 508,
            y: 56,
            w: 404,
            h: 428,
            zIndex: 4,
            content: 'Hình ảnh minh họa không gian làm việc hiện đại',
            imageUrl: '/src/assets/images/slide_team_workspace_1796041560318.jpg',
            borderRadius: 14,
          },
        ],
      };
      break;

    case 'media-cards':
      result = {
        id: slideId,
        title: seedTitle || 'Ba điểm nhấn kết hợp hình ảnh',
        layout: 'media-cards',
        speakerNotes: 'Giới thiệu từng thẻ hình ảnh từ trái sang phải.',
        elements: [
          {
            id: createId(),
            type: 'text',
            x: 56,
            y: 38,
            w: 420,
            h: 24,
            zIndex: 1,
            content: 'TRÌNH BÀY ĐA PHƯƠNG TIỆN',
            fontSize: 12,
            fontWeight: 'semibold',
            textAlign: 'left',
            color: theme.accent,
          },
          {
            id: createId(),
            type: 'heading',
            x: 56,
            y: 66,
            w: 848,
            h: 56,
            zIndex: 2,
            content: seedTitle || 'Ba góc nhìn trực quan kết hợp hình ảnh & mô tả',
            fontSize: 29,
            fontWeight: 'bold',
            textAlign: 'left',
            color: theme.textPrimary,
          },
          {
            id: createId(),
            type: 'image',
            x: 56,
            y: 138,
            w: 266,
            h: 152,
            zIndex: 3,
            content: 'Ảnh minh họa trụ cột 01',
            imageUrl: '/src/assets/images/slide_modern_architecture_1796041559826.jpg',
            borderRadius: 12,
          },
          {
            id: createId(),
            type: 'card',
            x: 56,
            y: 302,
            w: 266,
            h: 190,
            zIndex: 4,
            badge: '01',
            content: 'Không gian sáng tạo',
            subcontent: 'Kết nối hình ảnh thực tế với tiêu đề ngắn gọn giúp người nghe ghi nhớ nhanh.',
            fontSize: 17,
            color: theme.textPrimary,
            bgColor: theme.surface,
            borderColor: theme.border,
            borderRadius: 12,
          },
          {
            id: createId(),
            type: 'image',
            x: 347,
            y: 138,
            w: 266,
            h: 152,
            zIndex: 5,
            content: 'Ảnh minh họa trụ cột 02',
            imageUrl: '/src/assets/images/slide_product_hardware_1796041559865.jpg',
            borderRadius: 12,
          },
          {
            id: createId(),
            type: 'card',
            x: 347,
            y: 302,
            w: 266,
            h: 190,
            zIndex: 6,
            badge: '02',
            content: 'Giải pháp trực quan',
            subcontent: 'Dễ dàng thay ảnh riêng cho từng thẻ bằng một lần nhấp trên Canvas.',
            fontSize: 17,
            color: theme.textPrimary,
            bgColor: theme.surface,
            borderColor: theme.border,
            borderRadius: 12,
          },
          {
            id: createId(),
            type: 'image',
            x: 638,
            y: 138,
            w: 266,
            h: 152,
            zIndex: 7,
            content: 'Ảnh minh họa trụ cột 03',
            imageUrl: '/src/assets/images/slide_team_workspace_1796041560318.jpg',
            borderRadius: 12,
          },
          {
            id: createId(),
            type: 'card',
            x: 638,
            y: 302,
            w: 266,
            h: 190,
            zIndex: 8,
            badge: '03',
            content: 'Hợp tác hiệu quả',
            subcontent: 'NOPE AI hỗ trợ tóm tắt và cập nhật chú thích đồng bộ cho toàn bộ thẻ.',
            fontSize: 17,
            color: theme.textPrimary,
            bgColor: theme.surface,
            borderColor: theme.border,
            borderRadius: 12,
          },
        ],
      };
      break;

    case 'cards':
      result = {
        id: slideId,
        title: seedTitle || 'Ba trụ cột triển khai',
        layout: 'cards',
        speakerNotes: 'Đi qua lần lượt từng trụ cột từ trái sang phải.',
        elements: [
          {
            id: createId(),
            type: 'text',
            x: 56,
            y: 46,
            w: 320,
            h: 26,
            zIndex: 1,
            content: 'CẤU TRÚC CHIẾN LƯỢC',
            fontSize: 12,
            fontWeight: 'semibold',
            textAlign: 'left',
            color: theme.accent,
          },
          {
            id: createId(),
            type: 'heading',
            x: 56,
            y: 78,
            w: 848,
            h: 64,
            zIndex: 2,
            content: seedTitle || 'Ba trụ cột giúp tăng tốc hiệu suất đội ngũ',
            fontSize: 32,
            fontWeight: 'bold',
            textAlign: 'left',
            color: theme.textPrimary,
          },
          {
            id: createId(),
            type: 'card',
            x: 56,
            y: 174,
            w: 266,
            h: 300,
            zIndex: 3,
            badge: '01',
            content: 'Khởi tạo nhanh với NOPE AI',
            subcontent:
              'Biến ý tưởng thô thành dàn ý mạch lạc và bộ slide hoàn chỉnh chỉ từ một đoạn mô tả ngắn.',
            fontSize: 18,
            color: theme.textPrimary,
            bgColor: theme.surface,
            borderColor: theme.border,
            borderRadius: 12,
          },
          {
            id: createId(),
            type: 'card',
            x: 347,
            y: 174,
            w: 266,
            h: 300,
            zIndex: 4,
            badge: '02',
            content: 'Chỉnh sửa tự do từng lớp',
            subcontent:
              'Kéo thả, thay đổi kích thước, căn chỉnh lưới và sửa chữ trực tiếp ngay trên khung canvas 16:9.',
            fontSize: 18,
            color: theme.textPrimary,
            bgColor: theme.surface,
            borderColor: theme.border,
            borderRadius: 12,
          },
          {
            id: createId(),
            type: 'card',
            x: 638,
            y: 174,
            w: 266,
            h: 300,
            zIndex: 5,
            badge: '03',
            content: 'Xuất PowerPoint chuẩn',
            subcontent:
              'Tải xuống tệp .pptx tương thích hoàn toàn để trình chiếu hoặc chia sẻ ngay với đối tác.',
            fontSize: 18,
            color: theme.textPrimary,
            bgColor: theme.surface,
            borderColor: theme.border,
            borderRadius: 12,
          },
        ],
      };
      break;

    case 'metrics':
      result = {
        id: slideId,
        title: seedTitle || 'Kết quả đo lường nổi bật',
        layout: 'metrics',
        speakerNotes: 'Nhấn mạnh các con số tác động thực tế để tăng độ tin cậy.',
        elements: [
          {
            id: createId(),
            type: 'text',
            x: 56,
            y: 46,
            w: 360,
            h: 26,
            zIndex: 1,
            content: 'CHỈ SỐ HIỆU QUẢ',
            fontSize: 12,
            fontWeight: 'semibold',
            textAlign: 'left',
            color: theme.accent,
          },
          {
            id: createId(),
            type: 'heading',
            x: 56,
            y: 78,
            w: 848,
            h: 64,
            zIndex: 2,
            content: seedTitle || 'Tác động đo lường được sau 90 ngày áp dụng',
            fontSize: 32,
            fontWeight: 'bold',
            textAlign: 'left',
            color: theme.textPrimary,
          },
          {
            id: createId(),
            type: 'metric',
            x: 56,
            y: 184,
            w: 266,
            h: 230,
            zIndex: 3,
            badge: 'TỐC ĐỘ THIẾT KẾ',
            content: '4.5x',
            subcontent: 'Nhanh hơn khi lên dàn ý và trình bày slide hoàn chỉnh',
            fontSize: 48,
            color: theme.accent,
            bgColor: theme.surface,
            borderColor: theme.border,
            borderRadius: 12,
          },
          {
            id: createId(),
            type: 'metric',
            x: 347,
            y: 184,
            w: 266,
            h: 230,
            zIndex: 4,
            badge: 'TIẾT KIỆM THỜI GIAN',
            content: '68%',
            subcontent: 'Giảm thời gian căn chỉnh thủ công mỗi tuần cho nhóm dự án',
            fontSize: 48,
            color: theme.accent,
            bgColor: theme.surface,
            borderColor: theme.border,
            borderRadius: 12,
          },
          {
            id: createId(),
            type: 'metric',
            x: 638,
            y: 184,
            w: 266,
            h: 230,
            zIndex: 5,
            badge: 'MỨC ĐỘ HÀI LÒNG',
            content: '94%',
            subcontent: 'Người thuyết trình đánh giá bố cục rõ ràng và dễ theo dõi',
            fontSize: 48,
            color: theme.accent,
            bgColor: theme.surface,
            borderColor: theme.border,
            borderRadius: 12,
          },
        ],
      };
      break;

    case 'chart':
      result = {
        id: slideId,
        title: seedTitle || 'Biểu đồ tăng trưởng theo quý',
        layout: 'chart',
        speakerNotes: 'Giải thích xu hướng tăng trưởng rõ rệt qua từng quý trên biểu đồ.',
        elements: [
          {
            id: createId(),
            type: 'text',
            x: 56,
            y: 44,
            w: 320,
            h: 26,
            zIndex: 1,
            content: 'DỮ LIỆU TĂNG TRƯỞNG',
            fontSize: 12,
            fontWeight: 'semibold',
            textAlign: 'left',
            color: theme.accent,
          },
          {
            id: createId(),
            type: 'heading',
            x: 56,
            y: 74,
            w: 848,
            h: 58,
            zIndex: 2,
            content: seedTitle || 'Tăng trưởng doanh thu & quy mô người dùng qua 4 quý',
            fontSize: 30,
            fontWeight: 'bold',
            textAlign: 'left',
            color: theme.textPrimary,
          },
          {
            id: createId(),
            type: 'chart',
            x: 56,
            y: 152,
            w: 540,
            h: 324,
            zIndex: 3,
            content: 'Doanh thu định kỳ hàng quý (Tỷ VNĐ)',
            chartType: 'bar',
            chartUnit: 'Tỷ',
            chartData: [
              { label: 'Q1', value: 18 },
              { label: 'Q2', value: 29 },
              { label: 'Q3', value: 44 },
              { label: 'Q4', value: 68 },
            ],
            bgColor: theme.surface,
            borderColor: theme.border,
            color: theme.accent,
            borderRadius: 12,
          },
          {
            id: createId(),
            type: 'card',
            x: 620,
            y: 152,
            w: 284,
            h: 324,
            zIndex: 4,
            badge: 'ĐIỂM NHẤN CHÍNH',
            content: '+277% so với đầu năm',
            subcontent:
              'Tốc độ mở rộng tập khách hàng doanh nghiệp tăng mạnh từ Quý 3 nhờ tối ưu quy trình triển khai.',
            fontSize: 22,
            color: theme.textPrimary,
            bgColor: theme.surface,
            borderColor: theme.border,
            borderRadius: 12,
          },
        ],
      };
      break;

    case 'timeline':
      result = {
        id: slideId,
        title: seedTitle || 'Lộ trình triển khai 4 giai đoạn',
        layout: 'timeline',
        speakerNotes: 'Trình bày tiến độ từ bước thử nghiệm đến mở rộng toàn diện.',
        elements: [
          {
            id: createId(),
            type: 'text',
            x: 56,
            y: 44,
            w: 360,
            h: 26,
            zIndex: 1,
            content: 'KẾ HOẠCH THỰC THI',
            fontSize: 12,
            fontWeight: 'semibold',
            textAlign: 'left',
            color: theme.accent,
          },
          {
            id: createId(),
            type: 'heading',
            x: 56,
            y: 74,
            w: 848,
            h: 60,
            zIndex: 2,
            content: seedTitle || 'Lộ trình triển khai theo 4 cột mốc trọng tâm',
            fontSize: 30,
            fontWeight: 'bold',
            textAlign: 'left',
            color: theme.textPrimary,
          },
          {
            id: createId(),
            type: 'shape',
            x: 80,
            y: 176,
            w: 800,
            h: 3,
            zIndex: 2,
            content: '',
            bgColor: theme.border,
            borderRadius: 2,
          },
          {
            id: createId(),
            type: 'card',
            x: 56,
            y: 196,
            w: 198,
            h: 264,
            zIndex: 3,
            badge: 'GIAI ĐOẠN 01',
            content: 'Khảo sát & Chuẩn hóa',
            subcontent: 'Xác định mục tiêu cốt lõi và cấu trúc dữ liệu ban đầu.',
            fontSize: 16,
            color: theme.textPrimary,
            bgColor: theme.surface,
            borderColor: theme.border,
            borderRadius: 12,
          },
          {
            id: createId(),
            type: 'card',
            x: 273,
            y: 196,
            w: 198,
            h: 264,
            zIndex: 4,
            badge: 'GIAI ĐOẠN 02',
            content: 'Thử nghiệm nội bộ',
            subcontent: 'Chạy thử với nhóm tiên phong và thu thập phản hồi thực tế.',
            fontSize: 16,
            color: theme.textPrimary,
            bgColor: theme.surface,
            borderColor: theme.border,
            borderRadius: 12,
          },
          {
            id: createId(),
            type: 'card',
            x: 490,
            y: 196,
            w: 198,
            h: 264,
            zIndex: 5,
            badge: 'GIAI ĐOẠN 03',
            content: 'Ra mắt chính thức',
            subcontent: 'Triển khai diện rộng kèm tài liệu hướng dẫn đồng bộ.',
            fontSize: 16,
            color: theme.textPrimary,
            bgColor: theme.surface,
            borderColor: theme.border,
            borderRadius: 12,
          },
          {
            id: createId(),
            type: 'card',
            x: 707,
            y: 196,
            w: 198,
            h: 264,
            zIndex: 6,
            badge: 'GIAI ĐOẠN 04',
            content: 'Đo lường & Tối ưu',
            subcontent: 'Theo dõi chỉ số KPI hàng tuần và mở rộng quy mô.',
            fontSize: 16,
            color: theme.textPrimary,
            bgColor: theme.surface,
            borderColor: theme.border,
            borderRadius: 12,
          },
        ],
      };
      break;

    case 'comparison':
      result = {
        id: slideId,
        title: seedTitle || 'So sánh trước và sau tối ưu',
        layout: 'comparison',
        speakerNotes: 'Làm rõ sự khác biệt giữa cách làm cũ và giải pháp mới.',
        elements: [
          {
            id: createId(),
            type: 'text',
            x: 56,
            y: 44,
            w: 360,
            h: 26,
            zIndex: 1,
            content: 'ĐỐI CHIẾU PHƯƠNG ÁN',
            fontSize: 12,
            fontWeight: 'semibold',
            textAlign: 'left',
            color: theme.accent,
          },
          {
            id: createId(),
            type: 'heading',
            x: 56,
            y: 74,
            w: 848,
            h: 60,
            zIndex: 2,
            content: seedTitle || 'So sánh hiệu quả giữa hai mô hình vận hành',
            fontSize: 30,
            fontWeight: 'bold',
            textAlign: 'left',
            color: theme.textPrimary,
          },
          {
            id: createId(),
            type: 'card',
            x: 56,
            y: 164,
            w: 410,
            h: 312,
            zIndex: 3,
            badge: 'PHƯƠNG ÁN TRUYỀN THỐNG',
            content: 'Quy trình thủ công rời rạc',
            subcontent:
              '• Mất 3–5 giờ căn chỉnh bố cục từng slide\n• Khó đồng bộ màu sắc giữa nhiều người sửa\n• Thiếu gợi ý cấu trúc nội dung mạch lạc',
            fontSize: 19,
            color: theme.textPrimary,
            bgColor: theme.surface,
            borderColor: theme.border,
            borderRadius: 12,
          },
          {
            id: createId(),
            type: 'card',
            x: 494,
            y: 164,
            w: 410,
            h: 312,
            zIndex: 4,
            badge: 'VỚI NOPE SLIDES & NOPE AI',
            content: 'Quy trình thông minh hợp nhất',
            subcontent:
              '• Dựng dàn ý & bộ slide hoàn chỉnh trong vài giây\n• Tự động cân đối lưới thẻ, biểu đồ và chỉ số KPI\n• Tinh chỉnh từng pixel và xuất .pptx tức thì',
            fontSize: 19,
            color: theme.accent,
            bgColor: theme.surface,
            borderColor: theme.accent,
            borderRadius: 12,
          },
        ],
      };
      break;

    case 'bullets':
      result = {
        id: slideId,
        title: seedTitle || 'Nội dung chi tiết',
        layout: 'bullets',
        speakerNotes: 'Trình bày các luận điểm chính ngắn gọn, dễ nhớ.',
        elements: [
          {
            id: createId(),
            type: 'text',
            x: 64,
            y: 52,
            w: 360,
            h: 26,
            zIndex: 1,
            content: 'TỔNG HỢP LUẬN ĐIỂM',
            fontSize: 12,
            fontWeight: 'semibold',
            textAlign: 'left',
            color: theme.accent,
          },
          {
            id: createId(),
            type: 'heading',
            x: 64,
            y: 86,
            w: 832,
            h: 64,
            zIndex: 2,
            content: seedTitle || 'Những nguyên tắc cốt lõi để bài thuyết trình thuyết phục',
            fontSize: 32,
            fontWeight: 'bold',
            textAlign: 'left',
            color: theme.textPrimary,
          },
          {
            id: createId(),
            type: 'bullets',
            x: 64,
            y: 180,
            w: 832,
            h: 290,
            zIndex: 3,
            content: 'Luận điểm chính',
            items: [
              'Mỗi slide chỉ truyền tải một thông điệp trọng tâm rõ ràng.',
              'Ưu tiên số liệu cụ thể và biểu đồ trực quan thay cho đoạn văn dài.',
              'Sử dụng khoảng trắng hợp lý để người nghe tập trung vào ý chính.',
              'Kết thúc bằng hành động tiếp theo (Next Steps) cụ thể cho từng bên.',
            ],
            fontSize: 18,
            fontWeight: 'normal',
            textAlign: 'left',
            color: theme.textPrimary,
          },
        ],
      };
      break;

    case 'quote':
      result = {
        id: slideId,
        title: seedTitle || 'Thông điệp trọng tâm',
        layout: 'quote',
        speakerNotes: 'Dừng lại 2-3 giây để người nghe ngẫm thông điệp chính.',
        elements: [
          {
            id: createId(),
            type: 'shape',
            x: 448,
            y: 112,
            w: 64,
            h: 4,
            zIndex: 1,
            content: '',
            bgColor: theme.accent,
            borderRadius: 2,
          },
          {
            id: createId(),
            type: 'heading',
            x: 110,
            y: 150,
            w: 740,
            h: 200,
            zIndex: 2,
            content:
              seedTitle ||
              '“Thiết kế tốt không phải là thêm nhiều chi tiết, mà là giữ lại đúng điều khiến khán giả nhớ mãi.”',
            fontSize: 34,
            fontWeight: 'semibold',
            textAlign: 'center',
            color: theme.textPrimary,
          },
          {
            id: createId(),
            type: 'text',
            x: 240,
            y: 380,
            w: 480,
            h: 40,
            zIndex: 3,
            content: 'NGUYÊN TẮC THIẾT KẾ SLIDE HIỆN ĐẠI',
            fontSize: 13,
            fontWeight: 'semibold',
            textAlign: 'center',
            color: theme.accent,
          },
        ],
      };
      break;

    case 'blank':
    default:
      result = {
        id: slideId,
        title: seedTitle || 'Slide trống',
        layout: 'blank',
        speakerNotes: '',
        elements: [
          {
            id: createId(),
            type: 'heading',
            x: 64,
            y: 56,
            w: 832,
            h: 64,
            zIndex: 1,
            content: seedTitle || 'Tiêu đề slide mới',
            fontSize: 32,
            fontWeight: 'bold',
            textAlign: 'left',
            color: theme.textPrimary,
          },
          {
            id: createId(),
            type: 'text',
            x: 64,
            y: 140,
            w: 832,
            h: 100,
            zIndex: 2,
            content: 'Nhấp đúp để nhập nội dung hoặc dùng công cụ phía trên để thêm thẻ, biểu đồ, hình ảnh.',
            fontSize: 17,
            fontWeight: 'normal',
            textAlign: 'left',
            color: theme.textSecondary,
          },
        ],
      };
      break;
  }

  return withDefaultMotion(result);
}

export function createElement(
  type: SlideElementType,
  theme: SlideTheme,
  zIndex: number
): SlideElement {
  const id = createId();
  switch (type) {
    case 'heading':
      return {
        id,
        type: 'heading',
        x: 80,
        y: 80,
        w: 560,
        h: 72,
        zIndex,
        content: 'Tiêu đề mới',
        fontSize: 32,
        fontWeight: 'bold',
        textAlign: 'left',
        color: theme.textPrimary,
      };
    case 'text':
      return {
        id,
        type: 'text',
        x: 80,
        y: 180,
        w: 480,
        h: 88,
        zIndex,
        content: 'Nhấp đúp vào khung này để chỉnh sửa nội dung văn bản của bạn.',
        fontSize: 17,
        fontWeight: 'normal',
        textAlign: 'left',
        color: theme.textSecondary,
      };
    case 'bullets':
      return {
        id,
        type: 'bullets',
        x: 80,
        y: 170,
        w: 500,
        h: 220,
        zIndex,
        content: 'Danh sách ý chính',
        items: [
          'Ý chính thứ nhất ngắn gọn và súc tích',
          'Ý chính thứ hai kèm số liệu cụ thể',
          'Ý chính thứ ba định hướng hành động',
        ],
        fontSize: 17,
        fontWeight: 'normal',
        textAlign: 'left',
        color: theme.textPrimary,
      };
    case 'card':
      return {
        id,
        type: 'card',
        x: 120,
        y: 150,
        w: 280,
        h: 250,
        zIndex,
        badge: '01',
        content: 'Tiêu đề thẻ nội dung',
        subcontent: 'Mô tả ngắn gọn giải thích giá trị cốt lõi hoặc bước thực hiện.',
        fontSize: 18,
        color: theme.textPrimary,
        bgColor: theme.surface,
        borderColor: theme.border,
        borderRadius: 12,
      };
    case 'metric':
      return {
        id,
        type: 'metric',
        x: 140,
        y: 150,
        w: 260,
        h: 210,
        zIndex,
        badge: 'CHỈ SỐ MỤC TIÊU',
        content: '+128%',
        subcontent: 'Tăng trưởng người dùng hoạt động hàng tháng',
        fontSize: 44,
        color: theme.accent,
        bgColor: theme.surface,
        borderColor: theme.border,
        borderRadius: 12,
      };
    case 'chart':
      return {
        id,
        type: 'chart',
        x: 100,
        y: 140,
        w: 500,
        h: 300,
        zIndex,
        content: 'Biểu đồ tăng trưởng theo quý',
        chartType: 'bar',
        chartUnit: '%',
        chartData: [
          { label: 'Q1', value: 24 },
          { label: 'Q2', value: 42 },
          { label: 'Q3', value: 65 },
          { label: 'Q4', value: 88 },
        ],
        color: theme.accent,
        bgColor: theme.surface,
        borderColor: theme.border,
        borderRadius: 12,
      };
    case 'image':
      return {
        id,
        type: 'image',
        x: 480,
        y: 90,
        w: 400,
        h: 320,
        zIndex,
        content: 'Hình ảnh minh họa',
        imageUrl: '/src/assets/images/slide_product_hardware_1796041559865.jpg',
        borderRadius: 12,
      };
    case 'shape':
    default:
      return {
        id,
        type: 'shape',
        x: 160,
        y: 160,
        w: 240,
        h: 140,
        zIndex,
        content: '',
        bgColor: theme.surface,
        borderColor: theme.border,
        borderRadius: 12,
        opacity: 1,
      };
  }
}

/**
 * Intelligently reflows existing slide text content into a new layout preset
 */
export function reflowSlideToLayout(
  slide: Slide,
  targetLayout: SlideLayoutType,
  theme: SlideTheme
): Slide {
  const headingEl = slide.elements.find((e) => e.type === 'heading');
  const titleText = headingEl?.content || slide.title;
  const fresh = createSlideFromLayout(targetLayout, theme, titleText);

  const textChunks: string[] = [];
  const existingImages: string[] = [];

  for (const el of slide.elements) {
    if (el.type === 'image' && el.imageUrl) {
      existingImages.push(el.imageUrl);
    }
    if (el.type === 'text' && el.content && el.fontSize && el.fontSize >= 14) {
      textChunks.push(el.content);
    }
    if (el.type === 'bullets' && el.items?.length) {
      textChunks.push(...el.items);
    }
    if ((el.type === 'card' || el.type === 'metric') && el.content) {
      textChunks.push(el.subcontent ? `${el.content}: ${el.subcontent}` : el.content);
    }
  }

  let imageCursor = 0;
  let cardCursor = 0;
  const updatedElements = fresh.elements.map((el) => {
    if (el.type === 'image' && existingImages.length > 0) {
      const chosen = existingImages[imageCursor] || existingImages[0];
      imageCursor++;
      return { ...el, imageUrl: chosen };
    }
    if (el.type === 'card' && textChunks[cardCursor]) {
      const chunk = textChunks[cardCursor];
      cardCursor++;
      const [cTitle, ...rest] = chunk.split(':');
      return {
        ...el,
        content: cTitle.trim() || el.content,
        subcontent: rest.length > 0 ? rest.join(':').trim() : el.subcontent,
      };
    }
    if (el.type === 'bullets' && textChunks.length > 0) {
      return { ...el, items: textChunks.slice(0, 4) };
    }
    if (el.type === 'text' && el.fontSize && el.fontSize >= 15 && textChunks[0]) {
      return { ...el, content: textChunks[0] };
    }
    return el;
  });

  return {
    ...fresh,
    id: slide.id,
    speakerNotes: slide.speakerNotes || fresh.speakerNotes,
    elements: updatedElements,
  };
}
