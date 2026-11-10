import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { 
  CheckCircle, 
  Package, 
  Truck, 
  Home, 
  ShoppingBag, 
  Gift, 
  Clock,
  MapPin,
  Mail,
  Phone,
  CreditCard,
  Download,
  Share2,
  Calendar,
  Copy,
  FileText,
  Ruler,
  Palette
} from 'lucide-react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import { apiFetch } from '../utils/api'
import { formatCurrency } from '../utils/helpers'
import { useSeo } from '../utils/seo';
import { useCart } from '../context/CartContext';
import { readPendingPayment, clearPendingPayment, verifyCashfreePayment } from '../utils/cashfree';

interface Order {
  id: string
  custom_order_id?: string
  customer_name: string
  customer_email: string
  customer_phone?: string
  items: any[]
  total_amount: number
  payment_method?: string
  shipping_address?: string
  shipping_city?: string
  shipping_state?: string
  shipping_pincode?: string
  tracking_number?: string
  created_at?: string
  status?: string
  special_requests?: string
}

export default function OrderConfirmation() {
  useSeo({ title: 'Order Confirmed', noindex: true });
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const [order, setOrder] = useState<Order | null>(null)
  const [loading, setLoading] = useState(true)
  const [showConfetti, setShowConfetti] = useState(true)
  const [copySuccess, setCopySuccess] = useState(false)

  const orderId = searchParams.get('orderId')
  // Set when Cashfree redirects back here (UPI app / bank page) instead of closing its popup
  const cfOrderId = searchParams.get('cf_order_id')
  const { clearCart } = useCart()
  const [paymentProblem, setPaymentProblem] = useState<string | null>(null)

  useEffect(() => {
    if (!cfOrderId || orderId) return
    // Confirm the payment with the backend, then show the normal confirmation (?orderId=…)
    const pending = readPendingPayment(cfOrderId)
    verifyCashfreePayment(cfOrderId, pending?.order_data)
      .then(res => {
        if (res.success && res.order?.id) {
          clearPendingPayment()
          clearCart()
          navigate(`/order-confirmation?orderId=${res.order.id}`, { replace: true })
        } else {
          setPaymentProblem(res.error || 'We could not confirm this payment.')
          setLoading(false)
        }
      })
      .catch((err: any) => {
        setPaymentProblem(/not completed/i.test(err?.message || '')
          ? 'This payment was not completed, so nothing was charged. You can try again from your cart.'
          : 'We could not confirm your payment yet. If money was deducted from your account, please contact us with your phone number and we will sort it out.')
        setLoading(false)
      })
  }, [cfOrderId, orderId])

  useEffect(() => {
    if (cfOrderId && !orderId) return // handled above
    if (orderId) {
      fetchOrder()
    } else {
      navigate('/')
    }
    
    const timer = setTimeout(() => setShowConfetti(false), 3000)
    return () => clearTimeout(timer)
  }, [orderId])

  const fetchOrder = async () => {
    try {
      setLoading(true)
      
      const response = await apiFetch(`/api/orders/confirmation/${orderId}`, {
        method: 'GET',
      })
      setOrder(response)
      
    } catch (error) {
      console.error('Error fetching order:', error)
    } finally {
      setLoading(false)
    }
  }

  const getDisplayOrderId = () => {
    if (!order) return 'GFTD#000'
    return order.custom_order_id || `GFTD#${order.id.slice(-5).toUpperCase()}`
  }

  const handleCopyOrderId = () => {
    if (order) {
      navigator.clipboard.writeText(getDisplayOrderId())
      setCopySuccess(true)
      setTimeout(() => setCopySuccess(false), 2000)
    }
  }

  // Helper function to get variant display
  const getVariantDisplay = (item: any) => {
    const parts = []
    if (item.color_name) {
      parts.push(item.color_name)
    }
    if (item.size_name) {
      parts.push(`${item.size_name}${item.size_code ? ` (${item.size_code})` : ''}`)
    }
    return parts.length > 0 ? ` - ${parts.join(', ')}` : ''
  }

  const generatePDF = async () => {
    if (!order) return
    // The PDF library is big, so it is only fetched when someone asks for the invoice
    const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])

    const doc = new jsPDF()
    const displayOrderId = getDisplayOrderId()
    const pageWidth = doc.internal.pageSize.getWidth()
    
    // Header
    doc.setFontSize(28)
    doc.setTextColor(212, 175, 55)
    doc.setFont('helvetica', 'bold')
    doc.text('GFTD', 20, 25)
    
    doc.setFontSize(10)
    doc.setTextColor(100, 100, 100)
    doc.setFont('helvetica', 'normal')
    doc.text('Premium Gifts', 20, 32)
    
    // Invoice Title
    doc.setFontSize(20)
    doc.setTextColor(128, 0, 32)
    doc.setFont('helvetica', 'bold')
    doc.text('ORDER INVOICE', pageWidth - 20, 25, { align: 'right' })
    
    // Order Details
    doc.setFillColor(250, 250, 250)
    doc.roundedRect(20, 50, pageWidth - 40, 35, 3, 3, 'F')
    
    doc.setFontSize(10)
    doc.setTextColor(80, 80, 80)
    doc.setFont('helvetica', 'normal')
    doc.text('Order Number:', 25, 62)
    doc.text('Order Date:', 25, 72)
    doc.text('Payment Method:', 25, 82)
    
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(0, 0, 0)
    doc.text(displayOrderId, 65, 62)
    doc.text(order.created_at ? new Date(order.created_at).toLocaleDateString('en-IN', { 
      day: 'numeric', 
      month: 'long', 
      year: 'numeric'
    }) : new Date().toLocaleDateString(), 65, 72)
    doc.text((order.payment_method || 'Online').toUpperCase(), 65, 82)
    
    // Customer Information
    doc.setFontSize(14)
    doc.setTextColor(128, 0, 32)
    doc.setFont('helvetica', 'bold')
    doc.text('Customer Information', 20, 105)
    
    doc.setFontSize(10)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(80, 80, 80)
    doc.text('Name:', 20, 115)
    doc.text('Email:', 20, 122)
    doc.text('Phone:', 20, 129)
    
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(0, 0, 0)
    doc.text(order.customer_name, 45, 115)
    doc.text(order.customer_email, 45, 122)
    doc.text(order.customer_phone || 'N/A', 45, 129)
    
    // Shipping Address
    doc.setFontSize(14)
    doc.setTextColor(128, 0, 32)
    doc.setFont('helvetica', 'bold')
    doc.text('Shipping Address', pageWidth / 2 + 10, 105)
    
    doc.setFontSize(10)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(0, 0, 0)
    
    const addressParts = [
      order.shipping_address,
      order.shipping_city,
      order.shipping_state,
      order.shipping_pincode
    ].filter((part, i) => part && (i === 0 || !String(order.shipping_address || '').includes(String(part))))
    
    const address = addressParts.join(', ') || 'Address not provided'
    const addressLines = doc.splitTextToSize(address, pageWidth / 2 - 30)
    doc.text(addressLines, pageWidth / 2 + 10, 115)
    
    // Order Items Table
    doc.setFontSize(14)
    doc.setTextColor(128, 0, 32)
    doc.setFont('helvetica', 'bold')
    doc.text('Order Summary', 20, 155)
    
    const tableColumn = ["Item", "Variant", "Qty", "Unit Price", "Total"]
    const tableRows: any[] = []
    
    if (Array.isArray(order.items)) {
      order.items.forEach((item: any) => {
        // Handle combo items
        if (item.type === 'combo' && item.combo_products) {
          item.combo_products.forEach((cp: any) => {
            const variantText = []
            if (cp.color_name) variantText.push(cp.color_name)
            if (cp.size_name) variantText.push(cp.size_name)
            
            tableRows.push([
              `↳ ${cp.name}`,
              variantText.join(', ') || '-',
              cp.quantity.toString(),
              `₹${cp.price.toLocaleString()}`,
              `₹${(cp.price * cp.quantity).toLocaleString()}`
            ])
          })
          
          // Add combo total row
          tableRows.push([
            'COMBO TOTAL',
            item.combo_name || 'Custom Combo',
            '-',
            '-',
            `₹${item.price.toLocaleString()}`
          ])
        } else {
          // Regular item
          const variantText = []
          if (item.color_name) variantText.push(`Color: ${item.color_name}`)
          if (item.size_name) variantText.push(`Size: ${item.size_name}${item.size_code ? ` (${item.size_code})` : ''}`)
          
          tableRows.push([
            item.name,
            variantText.join(', ') || '-',
            item.quantity.toString(),
            `₹${item.price.toLocaleString()}`,
            `₹${(item.price * item.quantity).toLocaleString()}`
          ])
        }
      })
    }
    
    // Use autoTable correctly
    autoTable(doc, {
      startY: 160,
      head: [tableColumn],
      body: tableRows,
      theme: 'grid',
      headStyles: {
        fillColor: [128, 0, 32],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
      alternateRowStyles: {
        fillColor: [245, 245, 250],
      },
      columnStyles: {
        0: { cellWidth: 70 },
        1: { cellWidth: 40 },
        2: { cellWidth: 20, halign: 'center' },
        3: { cellWidth: 30, halign: 'right' },
        4: { cellWidth: 30, halign: 'right' },
      },
      margin: { left: 20, right: 20 },
    })
    
    // Get the last Y position
    const finalY = (doc as any).lastAutoTable.finalY + 10
    
    // Total Amount
    doc.setFillColor(250, 250, 250)
    doc.roundedRect(pageWidth - 80, finalY, 60, 20, 3, 3, 'F')
    
    doc.setFontSize(10)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(80, 80, 80)
    doc.text('Total Amount:', pageWidth - 75, finalY + 8)
    
    doc.setFontSize(12)
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(212, 175, 55)
    doc.text(`₹${order.total_amount.toLocaleString()}`, pageWidth - 25, finalY + 13, { align: 'right' })
    
    // GFTD Contact Information
    doc.setFontSize(9)
    doc.setTextColor(150, 150, 150)
    doc.setFont('helvetica', 'normal')
    doc.text('GFTD - Premium Gifts', pageWidth / 2, finalY + 40, { align: 'center' })
    doc.text('care@gftd.com | +91 8240398515', pageWidth / 2, finalY + 45, { align: 'center' })
    doc.text('Mumbai, India', pageWidth / 2, finalY + 50, { align: 'center' })
    
    doc.save(`GFTD_Invoice_${displayOrderId.replace('#', '_')}.pdf`)
  }

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'My GFTD Order',
          text: `Just ordered from GFTD! Order #${getDisplayOrderId()}`,
          url: window.location.href,
        })
      } catch (error) {
        console.log('Error sharing:', error)
      }
    }
  }

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center bg-gradient-to-br from-primary-50/50 to-secondary-50/50">
        <motion.div
          animate={{ 
            scale: [1, 1.2, 1],
            rotate: [0, 360, 360]
          }}
          transition={{ 
            duration: 2,
            repeat: Infinity,
            ease: "easeInOut"
          }}
          className="relative"
        >
          <div className="w-20 h-20 border-4 border-primary-200 border-t-primary-600 rounded-full animate-spin"></div>
          <Gift className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-8 h-8 text-primary-600" />
        </motion.div>
        <motion.p 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
          className="mt-6 text-xl font-medium text-gray-700"
        >
          {cfOrderId && !orderId ? 'Confirming your payment...' : 'Fetching your order details...'}
        </motion.p>
        <p className="text-gray-500 mt-2">This will just take a moment</p>
      </div>
    )
  }

  if (paymentProblem) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center px-4 text-center">
        <Package className="w-12 h-12 text-premium-gold mb-5" />
        <h2 className="font-serif text-3xl text-gray-900 mb-3">Payment not confirmed</h2>
        <p className="text-gray-600 max-w-md">{paymentProblem}</p>
        <p className="text-gray-500 text-sm mt-2">Payment reference: <span className="font-mono">{cfOrderId}</span></p>
        <div className="mt-8 flex flex-col sm:flex-row gap-3">
          <button onClick={() => navigate('/checkout')} className="px-7 py-3 rounded-full bg-premium-charcoal text-white text-sm font-semibold hover:bg-black">Back to checkout</button>
          <a href="mailto:care@gftd.in" className="px-7 py-3 rounded-full border border-gray-300 text-sm font-medium hover:border-gray-400">Contact care@gftd.in</a>
        </div>
      </div>
    )
  }

  if (!order) {
    return (
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="min-h-[70vh] flex flex-col items-center justify-center px-4"
      >
        <motion.div
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ type: 'spring', stiffness: 200, delay: 0.2 }}
          className="w-32 h-32 bg-gradient-to-br from-red-100 to-orange-100 rounded-full flex items-center justify-center mb-8 shadow-xl"
        >
          <Package className="w-16 h-16 text-red-600" />
        </motion.div>
        
        <h2 className="text-4xl md:text-5xl font-serif font-bold text-gray-900 mb-4 text-center">
          Order Not Found
        </h2>
        <p className="text-xl text-gray-600 mb-8 text-center max-w-md">
          The order you're looking for doesn't exist or may have been removed.
        </p>
        
        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={() => navigate('/')}
          className="bg-gradient-to-r from-primary-600 to-primary-700 text-white px-10 py-4 rounded-xl font-semibold hover:from-primary-700 hover:to-primary-800 transition-all duration-300 flex items-center gap-3 shadow-lg shadow-primary-600/30"
        >
          <Home className="w-5 h-5" />
          Return to Homepage
        </motion.button>
      </motion.div>
    )
  }

  const displayOrderId = getDisplayOrderId()

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-white to-gray-50 py-8 md:py-12 px-4">
      {/* Confetti Effect */}
      <AnimatePresence>
        {showConfetti && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 pointer-events-none z-50"
          >
            {[...Array(50)].map((_, i) => (
              <motion.div
                key={i}
                initial={{
                  x: Math.random() * window.innerWidth,
                  y: -20,
                  rotate: 0,
                  scale: Math.random() * 0.5 + 0.5,
                }}
                animate={{
                  y: window.innerHeight + 100,
                  rotate: Math.random() * 360,
                }}
                transition={{
                  duration: Math.random() * 3 + 2,
                  repeat: Infinity,
                  delay: Math.random() * 2,
                  ease: "linear",
                }}
                className="absolute w-3 h-3 rounded-full"
                style={{
                  background: `hsl(${Math.random() * 360}, 70%, 50%)`,
                }}
              />
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="max-w-4xl mx-auto">
        {/* Success Header */}
        <motion.div
          initial={{ opacity: 0, y: -50 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center mb-8 md:mb-12"
        >
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 200 }}
            className="w-24 h-24 bg-gradient-to-br from-green-100 to-emerald-100 rounded-full flex items-center justify-center mx-auto mb-6 shadow-xl"
          >
            <CheckCircle className="w-12 h-12 text-green-600" />
          </motion.div>
          
          <h1 className="text-4xl md:text-5xl font-serif font-light text-gray-900 mb-3">
            Order confirmed
          </h1>
          <p className="mb-3 inline-flex items-center gap-2 rounded-full bg-theme-paper px-4 py-1.5 text-sm text-gray-700">
            Order number <strong className="font-semibold tracking-wide text-theme-ink">{getDisplayOrderId()}</strong>
          </p>
          <p className="text-lg md:text-xl text-gray-600">
            Thank you for choosing GFTD, {order.customer_name?.split(' ')[0] || 'there'}!
          </p>

          {/* Order Date */}
          <p className="text-sm text-gray-500 mt-4 flex items-center justify-center gap-2">
            <Calendar className="w-4 h-4" />
            {order.created_at ? new Date(order.created_at).toLocaleDateString('en-IN', { 
              day: 'numeric', 
              month: 'long', 
              year: 'numeric'
            }) : new Date().toLocaleDateString()}
          </p>

          {/* Action Buttons */}
          <div className="flex items-center justify-center gap-3 mt-6">
            <button
              onClick={generatePDF}
              className="inline-flex items-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors"
            >
              <FileText className="w-4 h-4" />
              Download Invoice
            </button>
            <button
              onClick={handleShare}
              className="inline-flex items-center gap-2 px-4 py-2 bg-white text-gray-700 rounded-lg hover:bg-gray-50 transition-colors border border-gray-200"
            >
              <Share2 className="w-4 h-4" />
              Share
            </button>
          </div>
        </motion.div>

        {/* Order Details Grid */}
        <div className="grid md:grid-cols-2 gap-6">
          {/* Order Summary */}
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.2 }}
            className="bg-white rounded-xl shadow-lg p-6"
          >
            <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
              <ShoppingBag className="w-5 h-5 text-primary-600" />
              Order Summary
            </h2>
            
            <div className="space-y-3">
{Array.isArray(order.items) && order.items.map((item: any, index: number) => (
  <div key={index} className="border-b last:border-0 pb-3 last:pb-0">
    <div className="flex justify-between items-center">
      <div>
        <div className="flex items-center gap-2">
          {item.color_code && (
            <div 
              className="w-3 h-3 rounded-full border border-gray-300"
              style={{ backgroundColor: item.color_code }}
              title={item.color_name}
            />
          )}
          <p className="font-medium">{item.name}</p>
        </div>
        <div className="flex items-center gap-2 mt-1 text-xs text-gray-500">
          {item.color_name && (
            <span className="flex items-center gap-1">
              <Palette className="w-3 h-3" />
              {item.color_name}
            </span>
          )}
          {item.size_name && (
            <span className="flex items-center gap-1">
              <Ruler className="w-3 h-3" />
              {item.size_name}
              {item.size_code && ` (${item.size_code})`}
            </span>
          )}
        </div>
        <p className="text-sm text-gray-500">Qty: {item.quantity} × {formatCurrency(item.price)}</p>
      </div>
      <p className="font-semibold">₹{(item.price * item.quantity).toLocaleString()}</p>
    </div>
  </div>
))}
              
              <div className="pt-4 mt-2 border-t">
                <div className="flex justify-between text-lg font-bold">
                  <span>Total</span>
                  <span className="text-primary-600">₹{order.total_amount.toLocaleString()}</span>
                </div>
                <div className="flex items-center gap-2 mt-3 text-sm text-gray-500">
                  <CreditCard className="w-4 h-4" />
                  <span>
                    {order.payment_method === 'cod'
                      ? 'Cash on Delivery – pay when your order arrives'
                      : `Paid via ${order.payment_method?.toUpperCase() || 'Online'}`}
                  </span>
                </div>
              </div>
            </div>
          </motion.div>

          {/* Shipping Information */}
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.3 }}
            className="bg-white rounded-xl shadow-lg p-6"
          >
            <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
              <Truck className="w-5 h-5 text-theme-ink" />
              Shipping Details
            </h2>
            
            <div className="space-y-4">
              <div className="flex gap-3">
                <MapPin className="w-5 h-5 text-gray-400 flex-shrink-0" />
                <div>
                  <p className="font-medium">{order.customer_name}</p>
                  <p className="text-gray-600 text-sm mt-1">
                    {[order.shipping_address, order.shipping_city, order.shipping_state, order.shipping_pincode]
                      .filter((part, i) => part && (i === 0 || !String(order.shipping_address || '').includes(String(part))))
                      .join(', ')}
                  </p>
                </div>
              </div>
              
              <div className="flex gap-3">
                <Mail className="w-5 h-5 text-gray-400 flex-shrink-0" />
                <p className="text-gray-600">{order.customer_email}</p>
              </div>
              
              {order.customer_phone && (
                <div className="flex gap-3">
                  <Phone className="w-5 h-5 text-gray-400 flex-shrink-0" />
                  <p className="text-gray-600">{order.customer_phone}</p>
                </div>
              )}
              
              {order.special_requests && (
                <div className="mt-4 pt-4 border-t">
                  <p className="text-sm text-gray-500">Special Requests</p>
                  <p className="text-gray-700 mt-1">{order.special_requests}</p>
                </div>
              )}
            </div>
          </motion.div>

          {/* Order Status */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4 }}
            className="bg-white rounded-xl shadow-lg p-6 md:col-span-2"
          >
            <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
              <Clock className="w-5 h-5 text-theme-ink" />
              Order Status
            </h2>
            
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              {[
                { status: 'Confirmed', icon: CheckCircle, active: true },
                { status: 'Processing', icon: Package, active: true },
                { status: 'Shipped', icon: Truck, active: false },
                { status: 'Delivered', icon: Gift, active: false },
              ].map((step, index) => (
                <div key={step.status} className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                    step.active ? 'bg-green-100' : 'bg-gray-100'
                  }`}>
                    <step.icon className={`w-5 h-5 ${
                      step.active ? 'text-green-600' : 'text-gray-400'
                    }`} />
                  </div>
                  <div>
                    <p className={`font-medium ${
                      step.active ? 'text-green-700' : 'text-gray-500'
                    }`}>{step.status}</p>
                    <p className="text-xs text-gray-400">
                      {index === 0 ? 'Just now' : 
                       index === 1 ? '' :
                       index === 2 ? '' : ''}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {order.tracking_number && (
              <div className="mt-4 p-3 bg-theme-ink/5 rounded-lg">
                <p className="text-sm text-theme-ink">Tracking Number: {order.tracking_number}</p>
              </div>
            )}
          </motion.div>
        </div>

        {/* Footer */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.6 }}
          className="text-center mt-8 text-sm text-gray-500"
        >
          <p>We'll send you updates on your order status via email.</p>
          <p className="mt-1">For any queries, contact support@gftd.com</p>
        </motion.div>
      </div>
    </div>
  )
}